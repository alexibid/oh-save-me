import { Injectable, inject } from '@angular/core';
import { InvestmentType, Transaction } from '@domain/models/transaction';
import { CategoryMlService } from '@application/services/category-ml.service';
import { categorizeInvestmentTransaction } from '@domain/services/investment-category';
import { parseDate, normalizeAmount } from '@ibid/utils';
import { isSummaryRow, isRefundDescription, INVESTMENT_TYPE_MAP } from '@domain/shared/csv-split.utils';
import { readExcelRows } from '@application/excel-rows.reader';
import { ColumnMapping } from '@application/csv-column-mapping';
import { TransactionHasher } from '@application/transaction-hasher.service';

@Injectable({
  providedIn: 'root',
})
export class ExcelStatementParser {
  private readonly mlService = inject(CategoryMlService);
  private readonly hasher = inject(TransactionHasher);

  public getRawRows(arrayBuffer: ArrayBuffer, maxRows = 6): { headerIdx: number; rows: string[][] } {
    try {
      const rows = readExcelRows(arrayBuffer);

      if (rows.length === 0) return { headerIdx: 0, rows: [] };

      let headerIdx = 0;
      for (let i = 0; i < Math.min(15, rows.length); i++) {
        const row = rows[i] || [];
        const rowStr = row.map(cell => String(cell).toLowerCase()).join(' ');
        const hasDate = rowStr.includes('data') || rowStr.includes('date');
        const hasDesc = rowStr.includes('movimento') || rowStr.includes('desc') || rowStr.includes('payee');
        const hasAmount = rowStr.includes('montante') || rowStr.includes('amount') || rowStr.includes('valor') || rowStr.includes('deb');

        if (hasDate && (hasDesc || hasAmount)) {
          headerIdx = i;
          break;
        }
      }

      const resultRows = rows.slice(headerIdx, headerIdx + maxRows).map(row =>
        (row || []).map(cell => cell === null || cell === undefined ? '' : String(cell).trim())
      );

      return { headerIdx, rows: resultRows };
    } catch (err) {
      console.error('[CsvParserService] Failed to read raw Excel rows:', err);
      return { headerIdx: 0, rows: [] };
    }
  }

  public async parse(arrayBuffer: ArrayBuffer, mapping: ColumnMapping, headerRowIndex = 0, accountId = 'default_account'): Promise<Transaction[]> {
    await this.mlService.loadRules();
    try {
      const rows = readExcelRows(arrayBuffer);

      if (rows.length <= headerRowIndex + 1) return [];

      const transactions: Transaction[] = [];
      const dateIdx = mapping.dateIdx;
      const descIdx = mapping.descIdx;
      const amountIdx = mapping.amountIdx;
      const debitIdx = mapping.debitIdx;
      const creditIdx = mapping.creditIdx;
      const occurrenceCounts = new Map<string, number>();

      for (let i = headerRowIndex + 1; i < rows.length; i++) {
        const row = rows[i];
        if (!row || row.length === 0 || row.length < Math.max(dateIdx, descIdx, amountIdx, creditIdx ?? 0, debitIdx ?? 0) + 1) continue;

        const rawDate = String(row[dateIdx] || '');
        const description = String(row[descIdx] || 'Unnamed Transaction');

        const date = rawDate ? parseDate(rawDate) : null;
        if (!date || this.isSummaryDescription(description)) continue;

        let amount = 0;
        if ((debitIdx !== undefined && debitIdx >= 0) || (creditIdx !== undefined && creditIdx >= 0)) {
          const rawDebit = debitIdx !== undefined && debitIdx >= 0 ? String(row[debitIdx] || '') : '';
          const rawCredit = creditIdx !== undefined && creditIdx >= 0 ? String(row[creditIdx] || '') : '';
          if (rawCredit && rawCredit !== '0' && rawCredit !== 'undefined') {
            amount = normalizeAmount(rawCredit);
          } else if (rawDebit && rawDebit !== '0' && rawDebit !== 'undefined') {
            amount = -Math.abs(normalizeAmount(rawDebit));
          }
        } else if (amountIdx >= 0) {
          amount = normalizeAmount(String(row[amountIdx] || '0'));
        }

        let balance: number | undefined = undefined;
        if (mapping.balanceIdx !== undefined && mapping.balanceIdx >= 0) {
          const rawBalance = String(row[mapping.balanceIdx] || '');
          if (rawBalance) {
            balance = normalizeAmount(rawBalance);
          }
        }

        let shares: number | undefined = undefined;
        if (mapping.sharesIdx !== undefined && mapping.sharesIdx >= 0) {
          const val = String(row[mapping.sharesIdx] || '');
          if (val) shares = normalizeAmount(val);
        }

        let price: number | undefined = undefined;
        if (mapping.priceIdx !== undefined && mapping.priceIdx >= 0) {
          const val = String(row[mapping.priceIdx] || '');
          if (val) price = normalizeAmount(val);
        }

        let fee: number | undefined = undefined;
        if (mapping.feeIdx !== undefined && mapping.feeIdx >= 0) {
          const val = String(row[mapping.feeIdx] || '');
          if (val) fee = normalizeAmount(val);
        }

        let tax: number | undefined = undefined;
        if (mapping.taxIdx !== undefined && mapping.taxIdx >= 0) {
          const val = String(row[mapping.taxIdx] || '');
          if (val) tax = normalizeAmount(val);
        }

        let symbol: string | undefined = undefined;
        if (mapping.symbolIdx !== undefined && mapping.symbolIdx >= 0) {
          symbol = String(row[mapping.symbolIdx] || '');
        }

        let investmentType: InvestmentType | undefined = undefined;
        if (mapping.typeIdx !== undefined && mapping.typeIdx >= 0) {
          const rawType = String(row[mapping.typeIdx] || '').trim().toUpperCase();
          investmentType = INVESTMENT_TYPE_MAP[rawType] ?? 'other';
        }

        let assetName: string | undefined = undefined;
        if (mapping.assetNameIdx !== undefined && mapping.assetNameIdx >= 0) {
          const val = String(row[mapping.assetNameIdx] || '');
          if (val) assetName = val;
        }

        let assetType: string | undefined = undefined;
        if (mapping.assetTypeIdx !== undefined && mapping.assetTypeIdx >= 0) {
          const val = String(row[mapping.assetTypeIdx] || '');
          if (val) assetType = val;
        }

        if (shares !== undefined && investmentType === 'sell') {
          shares = Math.abs(shares);
        }

        const isRefund = this.detectIsRefund(description, amount);
        const category = categorizeInvestmentTransaction(investmentType) ?? this.mlService.predict(description, isRefund);

        const dedupKey = `${date}|${description}|${amount}`;
        const occurrence = occurrenceCounts.get(dedupKey) ?? 0;
        occurrenceCounts.set(dedupKey, occurrence + 1);
        const id = await this.hasher.generateHash(date, description, amount, accountId, occurrence);

        transactions.push({
          id, date, description, amount, category, balance, accountId, importBatchId: '',
          shares, price, fee, tax, symbol, investmentType, assetName, assetType
        });
      }

      return transactions;
    } catch (err) {
      console.error('[CsvParserService] Failed to parse Excel with mapping:', err);
      return [];
    }
  }

  private detectIsRefund(description: string, amount: number): boolean {
    if (amount <= 0) return false;
    return isRefundDescription(description);
  }

  private isSummaryDescription(description: string): boolean {
    return isSummaryRow(description);
  }
}
