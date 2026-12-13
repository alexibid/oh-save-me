import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SimpleChange, signal } from '@angular/core';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { ImportAssistantDialog } from './import-assistant-dialog';
import { I18nService } from '@ui/shared/i18n-shared';
import { TRANSACTION_REPOSITORY_TOKEN } from '@application/tokens';
import { APP_STORE_TOKEN } from '@application/app-store';
import { PersistMappingCorrectionUseCase } from '@application/use-cases/persist-mapping-correction.use-case';
import { FinancialAccount } from '@domain/models/account';
import { ImportBatch } from '@domain/models/import-batch';
import { Transaction } from '@domain/models/transaction';
import { CategoryInfo } from '@domain/models/category';
import { MOCK_ACCOUNT_FILE_IMPORT_BANK } from '@/mocks/accounts.mock';
import {
  buildExcelDateBuffer,
  buildTextDateExcelBuffer,
  createCorruptExcelFile,
  createExcelFile,
  EXCEL_IMPORT_MOCK_DATA
} from '@/mocks/excel-workbook.mock';

describe('ImportAssistantDialog file import', () => {
  let component: ImportAssistantDialog;
  let fixture: ComponentFixture<ImportAssistantDialog>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ImportAssistantDialog, NoopAnimationsModule],
      providers: [
        {
          provide: TRANSACTION_REPOSITORY_TOKEN,
          useValue: {
            getAll: vi.fn().mockResolvedValue([]),
            saveAll: vi.fn().mockResolvedValue(undefined),
            update: vi.fn().mockResolvedValue(undefined),
            delete: vi.fn().mockResolvedValue(undefined)
          }
        },
        {
          provide: APP_STORE_TOKEN,
          useValue: {
            accounts: signal<FinancialAccount[]>([MOCK_ACCOUNT_FILE_IMPORT_BANK]),
            categories: signal<CategoryInfo[]>([]),
            importBatches: signal<ImportBatch[]>([]),
            transactions: signal<Transaction[]>([]),
            addAccount: vi.fn().mockResolvedValue(undefined),
            addImportBatch: vi.fn().mockResolvedValue(undefined),
            updateAccount: vi.fn().mockResolvedValue(undefined),
            setTransactions: vi.fn()
          }
        },
        {
          provide: PersistMappingCorrectionUseCase,
          useValue: { execute: vi.fn().mockResolvedValue(undefined) }
        },
        I18nService
      ]
    }).compileComponents();

    await TestBed.inject(I18nService).setLanguage('en');

    fixture = TestBed.createComponent(ImportAssistantDialog);
    component = fixture.componentInstance;
    component.visible = true;
    component.ngOnChanges({ visible: new SimpleChange(false, true, true) });
    fixture.detectChanges();
    await fixture.whenStable();
  });

  afterEach(() => {
    component.visible = false;
    component.ngOnChanges({ visible: new SimpleChange(true, false, false) });
  });

  it('should import every row with the correct date from .xlsx and .xls files whose dates are Excel-formatted date cells', async () => {
    const xlsxFile = createExcelFile(
      'statement.xlsx',
      buildExcelDateBuffer(EXCEL_IMPORT_MOCK_DATA.dateRows, 'xlsx')
    );
    component['onFileSelected'](xlsxFile);

    await vi.waitFor(() => {
      expect(component['rawFileRows']().length).toBeGreaterThan(0);
    });

    component['selectedAccountId'].set(MOCK_ACCOUNT_FILE_IMPORT_BANK.id);
    component['columnMappings'].set(['date', 'desc', 'amount']);
    await component['analyzeFile']();

    expect(component['parsedTransactions']().map(t => t.date)).toEqual(['2026-07-01', '2026-07-02']);

    const xlsFile = createExcelFile(
      'statement.xls',
      buildExcelDateBuffer(EXCEL_IMPORT_MOCK_DATA.dateRows, 'xls')
    );
    component['onFileSelected'](xlsFile);

    await vi.waitFor(() => {
      expect(component['loadedFileName']()).toBe('statement.xls');
      expect(component['isAnalyzingFile']()).toBe(false);
    });

    component['selectedAccountId'].set(MOCK_ACCOUNT_FILE_IMPORT_BANK.id);
    component['columnMappings'].set(['date', 'desc', 'amount']);
    await component['analyzeFile']();

    expect(component['parsedTransactions']().map(t => t.date)).toEqual(['2026-07-01', '2026-07-02']);
  });

  it('should import Excel files with text dates and CSV files with the same dates as before', async () => {
    const textExcelFile = createExcelFile(
      'text-dates.xlsx',
      buildTextDateExcelBuffer(EXCEL_IMPORT_MOCK_DATA.textDateRows, 'xlsx')
    );
    component['onFileSelected'](textExcelFile);

    await vi.waitFor(() => {
      expect(component['rawFileRows']().length).toBeGreaterThan(0);
    });

    component['selectedAccountId'].set(MOCK_ACCOUNT_FILE_IMPORT_BANK.id);
    component['columnMappings'].set(['date', 'desc', 'amount']);
    await component['analyzeFile']();

    expect(component['parsedTransactions']().map(t => t.date)).toEqual(['2026-07-15', '2026-07-16']);

    const csvFile = new File([EXCEL_IMPORT_MOCK_DATA.csvText], 'statement.csv', { type: 'text/csv' });
    component['onFileSelected'](csvFile);

    await vi.waitFor(() => {
      expect(component['loadedFileName']()).toBe('statement.csv');
      expect(component['isAnalyzingFile']()).toBe(false);
    });

    component['selectedAccountId'].set(MOCK_ACCOUNT_FILE_IMPORT_BANK.id);
    component['columnMappings'].set(['date', 'desc', 'amount']);
    await component['analyzeFile']();

    expect(component['parsedTransactions']().map(t => t.date)).toEqual(['2026-07-15', '2026-07-16']);
  });

  it('should show "This file could not be read", stop analysing, and allow choosing another file when a corrupt file is selected', async () => {
    component['onFileSelected'](createCorruptExcelFile('broken.xlsx'));

    await vi.waitFor(() => {
      fixture.detectChanges();
      const alert = document.body.querySelector('[role="alert"]');
      expect(alert?.textContent).toContain('This file could not be read');
    });

    expect(component['isAnalyzingFile']()).toBe(false);

    const validFile = createExcelFile(
      'valid.xlsx',
      buildExcelDateBuffer(EXCEL_IMPORT_MOCK_DATA.dateRows, 'xlsx')
    );
    component['onFileSelected'](validFile);

    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(component['rawFileRows']().length).toBeGreaterThan(0);
    });

    expect(component['fileReadFailed']()).toBe(false);
    expect(document.body.querySelector('[role="alert"]')).toBeNull();
  });
});
