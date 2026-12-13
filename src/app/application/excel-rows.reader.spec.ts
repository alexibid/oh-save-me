import { readExcelRows, readNamedExcelRows } from './excel-rows.reader';
import { FileUnreadableError } from '@domain/shared/file-unreadable.error';
import { normalizeAmount, parseDate } from '@ibid/utils';
import {
  appendNullPadding,
  buildRandomBytesBuffer,
  encodeSingleByte,
  encodeUtf16Le,
  overwriteHeader
} from '@/mocks/excel-bytes.mock';
import {
  buildExcelDateBuffer,
  buildTextDateExcelBuffer,
  EXCEL_IMPORT_MOCK_DATA
} from '@/mocks/excel-workbook.mock';

function parseStatementRows(buffer: ArrayBuffer): { date: string | null; amount: number }[] {
  return readNamedExcelRows('bank.xls', buffer)
    .slice(1)
    .map(([date, , amount]) => ({ date: parseDate(date), amount: normalizeAmount(amount) }));
}

describe('excel-rows.reader', () => {
  it('should read .xlsx and .xls files with Excel-formatted date cells as YYYY-MM-DD strings', () => {
    const xlsxRows = readNamedExcelRows(
      'statement.xlsx',
      buildExcelDateBuffer(EXCEL_IMPORT_MOCK_DATA.dateRows, 'xlsx')
    );
    const xlsRows = readNamedExcelRows(
      'statement.xls',
      buildExcelDateBuffer(EXCEL_IMPORT_MOCK_DATA.dateRows, 'xls')
    );

    expect(xlsxRows).toEqual([
      ['Date', 'Description', 'Amount'],
      ['2026-07-01', 'Coffee', '-3.5'],
      ['2026-07-02', 'Salary', '2500']
    ]);
    expect(xlsRows).toEqual([
      ['Date', 'Description', 'Amount'],
      ['2026-07-01', 'Coffee', '-3.5'],
      ['2026-07-02', 'Salary', '2500']
    ]);
  });

  it('should convert 1904-system Excel date cells to YYYY-MM-DD strings', () => {
    const buffer = buildExcelDateBuffer(EXCEL_IMPORT_MOCK_DATA.date1904Rows, 'xlsx', true);

    const rows = readExcelRows(buffer);

    expect(rows[1][0]).toBe('2026-07-01');
  });

  it('should preserve dates written as text in .xlsx and .xls files', () => {
    const xlsxRows = readNamedExcelRows(
      'text-dates.xlsx',
      buildTextDateExcelBuffer(EXCEL_IMPORT_MOCK_DATA.textDateRows, 'xlsx')
    );
    const xlsRows = readNamedExcelRows(
      'text-dates.xls',
      buildTextDateExcelBuffer(EXCEL_IMPORT_MOCK_DATA.textDateRows, 'xls')
    );

    expect(xlsxRows[1][0]).toBe('15-07-2026');
    expect(xlsxRows[2][0]).toBe('2026-07-16');
    expect(xlsRows[1][0]).toBe('15-07-2026');
    expect(xlsRows[2][0]).toBe('2026-07-16');
  });

  it('should throw FileUnreadableError for corrupt .xlsx and .xls buffers', () => {
    const corruptBytes = new Uint8Array(EXCEL_IMPORT_MOCK_DATA.corruptBytes).buffer;

    expect(() => readNamedExcelRows('broken.xlsx', corruptBytes)).toThrow(FileUnreadableError);
    expect(() => readNamedExcelRows('broken.xls', corruptBytes)).toThrow(FileUnreadableError);
  });

  it('should throw FileUnreadableError for a few kilobytes of random bytes named .xls', () => {
    [1, 2, 3, 4, 5].forEach((seed) => {
      const damaged = buildRandomBytesBuffer(4096, seed);

      expect(() => readNamedExcelRows('random.xls', damaged)).toThrow(FileUnreadableError);
    });
  });

  it('should throw FileUnreadableError for a real .xls with its header overwritten', () => {
    const workbook = buildTextDateExcelBuffer(EXCEL_IMPORT_MOCK_DATA.textDateRows, 'xls');
    [0x00, 0x41, 0xff].forEach((value) => {
      const damaged = overwriteHeader(workbook, 8, value);

      expect(() => readNamedExcelRows('damaged.xls', damaged)).toThrow(FileUnreadableError);
    });
  });

  it('should read an .xls written as an older BIFF stream', () => {
    const buffer = buildTextDateExcelBuffer(EXCEL_IMPORT_MOCK_DATA.textDateRows, 'biff2');

    expect(readNamedExcelRows('old.xls', buffer)[1][0]).toBe('15-07-2026');
  });

  it('should read an .xls that is really an HTML table', () => {
    const buffer = encodeSingleByte(EXCEL_IMPORT_MOCK_DATA.htmlTable);

    expect(readNamedExcelRows('bank.xls', buffer)).toEqual([
      ['Date', 'Description'],
      ['15-07-2026', 'Groceries']
    ]);
  });

  it('should read an .xls that is really tab text in Windows-1252 or UTF-16', () => {
    const singleByte = encodeSingleByte(EXCEL_IMPORT_MOCK_DATA.tabText);
    const utf16 = encodeUtf16Le(EXCEL_IMPORT_MOCK_DATA.tabText);

    [singleByte, utf16].forEach((buffer) => {
      const rows = readNamedExcelRows('bank.xls', buffer);

      expect(rows[0]).toEqual(EXCEL_IMPORT_MOCK_DATA.accentedRows[0]);
      expect(rows[1][1]).toBe(EXCEL_IMPORT_MOCK_DATA.accentedRows[1][1]);
    });
  });

  it('should keep day-first dates and comma decimals of text-based .xls files as written', () => {
    const { dayFirstTabText, dayFirstHtmlTable, dayFirstExpected } = EXCEL_IMPORT_MOCK_DATA;
    const buffers = [
      encodeSingleByte(dayFirstTabText),
      encodeUtf16Le(dayFirstTabText),
      encodeSingleByte(dayFirstHtmlTable)
    ];

    buffers.forEach((buffer) => {
      expect(readNamedExcelRows('bank.xls', buffer)[1]).toEqual(['05/03/2026', 'Groceries', '-45,30']);
      expect(parseStatementRows(buffer)).toEqual(dayFirstExpected);
    });
  });

  it('should accept text-based .xls files with trailing NUL padding', () => {
    const { dayFirstTabText, dayFirstHtmlTable, dayFirstExpected } = EXCEL_IMPORT_MOCK_DATA;
    const buffers = [
      encodeSingleByte(dayFirstTabText),
      encodeUtf16Le(dayFirstTabText),
      encodeSingleByte(dayFirstHtmlTable)
    ];

    buffers.forEach((buffer) => {
      [63, 64].forEach((length) => {
        expect(parseStatementRows(appendNullPadding(buffer, length))).toEqual(dayFirstExpected);
      });
    });
  });
});
