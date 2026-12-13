import * as XLSX from 'xlsx';

export interface ExcelDateRowInput {
  readonly serial: number;
  readonly format: string;
  readonly description: string;
  readonly amount: number;
}

function toArrayBuffer(workbook: XLSX.WorkBook, bookType: XLSX.BookType): ArrayBuffer {
  const output: unknown = XLSX.write(workbook, { type: 'array', bookType });
  if (output instanceof ArrayBuffer) return output;
  if (output instanceof Uint8Array) {
    const copy = new Uint8Array(output.byteLength);
    copy.set(output);
    return copy.buffer;
  }
  throw new Error('Unexpected workbook output buffer');
}

export function buildExcelDateBuffer(
  rows: readonly ExcelDateRowInput[],
  bookType: 'xlsx' | 'xls',
  date1904 = false
): ArrayBuffer {
  const worksheet: XLSX.WorkSheet = {
    A1: { t: 's', v: 'Date' },
    B1: { t: 's', v: 'Description' },
    C1: { t: 's', v: 'Amount' }
  };

  rows.forEach((row, index) => {
    const rowNumber = index + 2;
    worksheet[`A${rowNumber}`] = { t: 'n', v: row.serial, z: row.format };
    worksheet[`B${rowNumber}`] = { t: 's', v: row.description };
    worksheet[`C${rowNumber}`] = { t: 'n', v: row.amount };
  });

  worksheet['!ref'] = `A1:C${rows.length + 1}`;

  const workbook: XLSX.WorkBook = {
    SheetNames: ['Sheet1'],
    Sheets: { Sheet1: worksheet },
    Workbook: date1904 ? { WBProps: { date1904: true } } : undefined
  };

  return toArrayBuffer(workbook, bookType);
}

export function buildTextDateExcelBuffer(
  rows: readonly (readonly [string, string, number])[],
  bookType: 'xlsx' | 'xls' | 'biff2'
): ArrayBuffer {
  const sheetData: (string | number)[][] = [['Date', 'Description', 'Amount'], ...rows.map(r => [...r])];
  const worksheet = XLSX.utils.aoa_to_sheet(sheetData);
  const workbook: XLSX.WorkBook = {
    SheetNames: ['Sheet1'],
    Sheets: { Sheet1: worksheet }
  };
  return toArrayBuffer(workbook, bookType);
}

export function createExcelFile(
  fileName: string,
  buffer: ArrayBuffer
): File {
  return new File([buffer], fileName, {
    type: fileName.endsWith('.xls')
      ? 'application/vnd.ms-excel'
      : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });
}

export function createCorruptExcelFile(fileName: string): File {
  return new File([new Uint8Array(EXCEL_IMPORT_MOCK_DATA.corruptBytes)], fileName, {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });
}

export const EXCEL_IMPORT_MOCK_DATA = {
  dayFirstTabText: 'Date\tDescription\tAmount\n05/03/2026\tGroceries\t-45,30\n12/11/2026\tSalary\t1.234,56\n',
  dayFirstHtmlTable:
    '<html><body><table><tr><td>Date</td><td>Description</td><td>Amount</td></tr>' +
    '<tr><td>05/03/2026</td><td>Groceries</td><td>-45,30</td></tr>' +
    '<tr><td>12/11/2026</td><td>Salary</td><td>1.234,56</td></tr></table></body></html>',
  dayFirstExpected: [
    { date: '2026-03-05', amount: -45.3 },
    { date: '2026-11-12', amount: 1234.56 }
  ] as const,
  accentedRows: [
    ['Data', 'Descri\u00e7\u00e3o', 'Valor'],
    ['15-07-2026', 'Caf\u00e9', '-3,50']
  ] as readonly (readonly string[])[],
  tabText: 'Data\tDescri\u00e7\u00e3o\tValor\n15-07-2026\tCaf\u00e9\t-3,50\n',
  htmlTable:
    '<html><body><table><tr><td>Date</td><td>Description</td></tr>' +
    '<tr><td>15-07-2026</td><td>Groceries</td></tr></table></body></html>',

  dateRows: [
    { serial: 46204, format: 'yyyy-mm-dd', description: 'Coffee', amount: -3.5 },
    { serial: 46205, format: 'dd/mm/yyyy', description: 'Salary', amount: 2500 }
  ] as readonly ExcelDateRowInput[],
  expectedIsoDates: ['2026-07-01', '2026-07-02'] as readonly string[],
  textDateRows: [
    ['15-07-2026', 'Groceries', -42.5],
    ['2026-07-16', 'Internet', -35]
  ] as readonly (readonly [string, string, number])[],
  date1904Rows: [
    { serial: 44742, format: 'yyyy-mm-dd', description: 'Coffee', amount: -3.5 }
  ] as readonly ExcelDateRowInput[],
  corruptBytes: [0x00, 0x01, 0x02, 0x03, 0xff, 0xfe] as readonly number[],
  csvText: 'Date,Description,Amount\n15-07-2026,Groceries,-42.5\n2026-07-16,Internet,-35'
};
