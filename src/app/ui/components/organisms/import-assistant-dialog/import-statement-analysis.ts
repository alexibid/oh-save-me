import { CsvParserService, ColumnMapping } from '@application/csv-parser.service';
import { ImportBatch } from '@domain/models/import-batch';
import { Transaction } from '@domain/models/transaction';

export interface ParsedStatement {
  readonly transactions: Transaction[];
  readonly dataRows: string[][];
}

export interface ImportConflicts {
  readonly isDuplicateFile: boolean;
  readonly hasOverlap: boolean;
}

export interface ImportPeriod {
  readonly start: string;
  readonly end: string;
}

export async function parseStatement(
  csvParser: CsvParserService,
  fileName: string,
  content: string | ArrayBuffer,
  mapping: ColumnMapping,
  accountId: string
): Promise<ParsedStatement> {
  if (fileName.endsWith('.xlsx') || fileName.endsWith('.xls')) {
    const transactions = await csvParser.parseExcelWithMapping(content as ArrayBuffer, mapping, 0, accountId);
    const { rows } = csvParser.getRawExcelRows(content as ArrayBuffer, Infinity);
    return { transactions, dataRows: rows.slice(1) };
  }
  const contentStr = content as string;
  const parsedMeta = csvParser.getRawCsvLines(contentStr, Infinity);
  const transactions = await csvParser.parseCsvWithMapping(contentStr, mapping, parsedMeta.delimiter, parsedMeta.headerIdx, accountId);
  return { transactions, dataRows: parsedMeta.rows.slice(1) };
}

export function findImportPeriod(transactions: readonly Transaction[]): ImportPeriod {
  const sorted = [...transactions].sort((a, b) => a.date.localeCompare(b.date));
  return { start: sorted[0].date, end: sorted[sorted.length - 1].date };
}

export function findImportConflicts(
  batches: readonly ImportBatch[],
  accountId: string,
  period: ImportPeriod,
  fileChecksum: string
): ImportConflicts {
  const { start, end } = period;
  const isDuplicateFile = batches.some(b => b.fileChecksum === fileChecksum);
  const hasOverlap = batches.some(b =>
    b.accountId === accountId &&
    ((start >= b.startDate && start <= b.endDate) ||
     (end >= b.startDate && end <= b.endDate) ||
     (b.startDate >= start && b.startDate <= end))
  );
  return { isDuplicateFile, hasOverlap };
}

export interface ImportSummary extends ImportConflicts {
  readonly startDate: string;
  readonly endDate: string;
}

export function summarizeImport(
  transactions: readonly Transaction[],
  batches: readonly ImportBatch[],
  accountId: string,
  fileChecksum: string
): ImportSummary {
  if (transactions.length === 0) {
    return { startDate: '', endDate: '', isDuplicateFile: false, hasOverlap: false };
  }
  const period = findImportPeriod(transactions);
  const conflicts = findImportConflicts(batches, accountId, period, fileChecksum);
  return { startDate: period.start, endDate: period.end, ...conflicts };
}

export interface CategoryUpdate {
  readonly id: string;
  readonly category?: string;
}

export function applyCategoryUpdates(
  transactions: readonly Transaction[],
  updates: ReadonlyArray<CategoryUpdate>
): Transaction[] {
  const updatedMap = new Map<string, string>(updates.map(t => [t.id, t.category as string]));
  return transactions.map(tx => {
    const newCat = updatedMap.get(tx.id);
    return newCat ? { ...tx, category: newCat } : tx;
  });
}

export function attachAccount(
  transactions: readonly Transaction[],
  accountId: string,
  accountName: string | undefined
): Transaction[] {
  return transactions.map(t => ({ ...t, accountId, account: accountName || 'Import' }));
}
