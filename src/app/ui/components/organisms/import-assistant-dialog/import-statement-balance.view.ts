import { Signal, computed } from '@angular/core';
import { FinancialAccount } from '@domain/models/account';
import { DetectedMapping } from '@domain/models/column-mapping';
import { Transaction } from '@domain/models/transaction';
import { suggestCurrentBalance } from '@domain/services/suggest-current-balance';
import { computeChronologicalBalances } from '@domain/shared/balance-chain-order.utils';

export interface StatementBalanceSources {
  readonly statementBalanceInput: Signal<string>;
  readonly selectedAccount: Signal<FinancialAccount | undefined>;
  readonly parsedTransactions: Signal<Transaction[]>;
  readonly storedTransactions: Signal<readonly Transaction[]>;
}

export interface StatementBalanceView {
  readonly statementBalance: Signal<number | null>;
  readonly isStatementBalanceRequired: Signal<boolean>;
  readonly previewWithBalance: Signal<readonly Transaction[]>;
}

export function createStatementBalanceView(sources: StatementBalanceSources): StatementBalanceView {
  const statementBalance = computed<number | null>(() => {
    const raw = sources.statementBalanceInput().trim();
    if (!raw) return null;
    const n = parseFloat(raw.replace(',', '.'));
    return isNaN(n) ? null : n;
  });

  const isStatementBalanceRequired = computed<boolean>(() => sources.selectedAccount()?.type === 'bank_account');

  const previewWithBalance = computed<readonly Transaction[]>(() => {
    const newTxs = sources.parsedTransactions();
    const anchor = statementBalance();
    const acc = sources.selectedAccount();

    if (anchor === null || !acc || acc.type !== 'bank_account') {
      return newTxs;
    }

    const newIds = new Set(newTxs.map(t => t.id));
    const existing = sources.storedTransactions().filter(t => t.accountId === acc.id && !newIds.has(t.id));
    const combined = [...existing, ...newTxs];
    const totalAmount = combined.reduce((sum, t) => sum + t.amount, 0);
    const openingBalance = anchor - totalAmount;

    const ordered = computeChronologicalBalances(combined, openingBalance);

    return ordered
      .filter(t => newIds.has(t.id))
      .map(t => ({ ...t, balance: t.balance }))
      .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  });

  return { statementBalance, isStatementBalanceRequired, previewWithBalance };
}

export function suggestBalanceFromRows(mapping: DetectedMapping, dataRows: readonly string[][]): number | undefined {
  const balanceField = mapping.balance ?? mapping.availableBalance;
  const dateField = mapping.date;
  if (!balanceField || !dateField) return undefined;
  return suggestCurrentBalance(dataRows, dateField.columnIndex, balanceField.columnIndex);
}
