import { CsvParserService } from '@application/csv-parser.service';
import { readNamedExcelRows } from '@application/excel-rows.reader';

export interface LoadedStatement {
  readonly content: string | ArrayBuffer;
  readonly checksum: string;
  readonly previewRows: string[][];
}

const PREVIEW_ROW_COUNT = 6;

function isExcelFileName(fileName: string): boolean {
  const nameLower = fileName.toLowerCase();
  return nameLower.endsWith('.xlsx') || nameLower.endsWith('.xls');
}

async function loadExcelStatement(
  csvParser: CsvParserService,
  fileName: string,
  buffer: ArrayBuffer
): Promise<LoadedStatement> {
  const previewRows = readNamedExcelRows(fileName, buffer).slice(0, PREVIEW_ROW_COUNT);
  const checksum = await csvParser.calculateChecksum(buffer);
  return { content: buffer, checksum, previewRows };
}

async function loadCsvStatement(csvParser: CsvParserService, buffer: ArrayBuffer): Promise<LoadedStatement> {
  const checksum = await csvParser.calculateChecksum(buffer);
  const content = csvParser.decodeText(buffer);
  const { rows } = csvParser.getRawCsvLines(content, PREVIEW_ROW_COUNT);
  return { content, checksum, previewRows: rows };
}

export function loadStatement(
  csvParser: CsvParserService,
  fileName: string,
  buffer: ArrayBuffer
): Promise<LoadedStatement> {
  return isExcelFileName(fileName)
    ? loadExcelStatement(csvParser, fileName, buffer)
    : loadCsvStatement(csvParser, buffer);
}
