import * as XLSX from 'xlsx';
import { excelSerialToIsoDate, excelSerial1904ToIsoDate } from '@ibid/utils';
import { FileUnreadableError } from '@domain/shared/file-unreadable.error';

interface DateFormatDetector {
  is_date(format: string): boolean;
}

type SerialDateConverter = (serial: number) => string | null;

const ZIP_SIGNATURE: readonly number[] = [0x50, 0x4b];
const OLE_SIGNATURE: readonly number[] = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
const BIFF_STREAM_SIGNATURES: readonly (readonly number[])[] = [0x00, 0x02, 0x04, 0x08].map(
  (version) => [0x09, version]
);
const WORKBOOK_SIGNATURES = [ZIP_SIGNATURE, OLE_SIGNATURE, ...BIFF_STREAM_SIGNATURES];
const UTF16_BYTE_ORDER_MARKS = [
  { encoding: 'utf-16le', signature: [0xff, 0xfe] },
  { encoding: 'utf-16be', signature: [0xfe, 0xff] }
] as const;
const TEXT_CONTROL_CODES: readonly number[] = [0x09, 0x0a, 0x0b, 0x0c, 0x0d, 0x1a];
const FIRST_PRINTABLE_CODE = 0x20;
const XLSX_EXTENSION = '.xlsx';
const MINIMUM_TABLE_SIZE = 2;

function isDateFormatDetector(value: unknown): value is DateFormatDetector {
  return typeof value === 'object' && value !== null && 'is_date' in value && typeof value.is_date === 'function';
}

function isCell(value: unknown): value is XLSX.CellObject {
  return typeof value === 'object' && value !== null && 't' in value;
}

function startsWithSignature(bytes: Uint8Array, signature: readonly number[]): boolean {
  return signature.every((byte, index) => bytes[index] === byte);
}

function isTextCode(code: number): boolean {
  return code >= FIRST_PRINTABLE_CODE || TEXT_CONTROL_CODES.includes(code);
}

function findUtf16Mark(bytes: Uint8Array) {
  return UTF16_BYTE_ORDER_MARKS.find(({ signature }) => startsWithSignature(bytes, signature));
}

function isWorkbookContent(bytes: Uint8Array): boolean {
  return WORKBOOK_SIGNATURES.some((signature) => startsWithSignature(bytes, signature));
}

function withoutTextPadding(bytes: Uint8Array): Uint8Array {
  if (isWorkbookContent(bytes)) return bytes;
  const unitSize = findUtf16Mark(bytes) ? 2 : 1;
  let contentLength = bytes.length;
  while (contentLength > 0 && bytes[contentLength - 1] === 0) contentLength--;
  return bytes.subarray(0, Math.ceil(contentLength / unitSize) * unitSize);
}

function isUtf16Text(bytes: Uint8Array, encoding: string): boolean {
  try {
    const text = new TextDecoder(encoding, { fatal: true }).decode(bytes);
    return Array.from(text).every((character) => isTextCode(character.charCodeAt(0)));
  } catch {
    return false;
  }
}

function isTextContent(bytes: Uint8Array): boolean {
  const mark = findUtf16Mark(bytes);
  return mark ? isUtf16Text(bytes, mark.encoding) : bytes.every(isTextCode);
}

function isSupportedContent(bytes: Uint8Array): boolean {
  return isWorkbookContent(bytes) || isTextContent(bytes);
}

function readWorkbook(content: Uint8Array, fileName: string): XLSX.WorkBook {
  try {
    return XLSX.read(content, { type: 'array', cellNF: true, raw: true });
  } catch {
    throw new FileUnreadableError(fileName);
  }
}

function isDateCell(cell: XLSX.CellObject): cell is XLSX.CellObject & { v: number; z: string } {
  return cell.t === 'n'
    && typeof cell.v === 'number'
    && typeof cell.z === 'string'
    && isDateFormatDetector(XLSX.SSF)
    && XLSX.SSF.is_date(cell.z);
}

function cellToText(cell: unknown, toIsoDate: SerialDateConverter): string {
  if (!isCell(cell)) return '';
  if (isDateCell(cell)) {
    const isoDate = toIsoDate(cell.v);
    if (isoDate) return isoDate;
  }
  return String(cell.v ?? '').trim();
}

function buildRows(worksheet: XLSX.WorkSheet, range: XLSX.Range, toIsoDate: SerialDateConverter): string[][] {
  const rows: string[][] = [];
  for (let rowIndex = range.s.r; rowIndex <= range.e.r; rowIndex++) {
    const row: string[] = [];
    for (let columnIndex = range.s.c; columnIndex <= range.e.c; columnIndex++) {
      const address = XLSX.utils.encode_cell({ r: rowIndex, c: columnIndex });
      row.push(cellToText(worksheet[address], toIsoDate));
    }
    rows.push(row);
  }
  return rows;
}

function hasUsableTable(rows: readonly (readonly string[])[]): boolean {
  const widestRow = rows.reduce((widest, row) => Math.max(widest, row.length), 0);
  return rows.length >= MINIMUM_TABLE_SIZE && widestRow >= MINIMUM_TABLE_SIZE;
}

export function readExcelRows(buffer: ArrayBuffer, fileName = ''): string[][] {
  const content = withoutTextPadding(new Uint8Array(buffer));
  if (!isSupportedContent(content)) throw new FileUnreadableError(fileName);
  const workbook = readWorkbook(content, fileName);
  const worksheet = workbook.Sheets[workbook.SheetNames[0]];
  if (!worksheet?.['!ref']) throw new FileUnreadableError(fileName);

  const toIsoDate = workbook.Workbook?.WBProps?.date1904 === true ? excelSerial1904ToIsoDate : excelSerialToIsoDate;
  const rows = buildRows(worksheet, XLSX.utils.decode_range(worksheet['!ref']), toIsoDate);
  if (!hasUsableTable(rows)) throw new FileUnreadableError(fileName);
  return rows;
}

export function readNamedExcelRows(fileName: string, buffer: ArrayBuffer): string[][] {
  const isXlsx = fileName.toLowerCase().endsWith(XLSX_EXTENSION);
  if (isXlsx && !startsWithSignature(new Uint8Array(buffer), ZIP_SIGNATURE)) throw new FileUnreadableError(fileName);
  return readExcelRows(buffer, fileName);
}
