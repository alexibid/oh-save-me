import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SimpleChange, signal } from '@angular/core';
import { DialogModule } from '@angular/cdk/dialog';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { AccountCreateDialog } from './account-create-dialog';
import { CreateFinancialAccountUseCase } from '@application/use-cases/create-financial-account.use-case';
import { CreateCustomAccountUseCase } from '@application/use-cases/create-custom-account.use-case';
import { ImportCustomRecordsUseCase } from '@application/use-cases/import-custom-records.use-case';
import { CategoryMlService } from '@application/services/category-ml.service';
import { APP_STORE_TOKEN } from '@application/app-store';
import { I18nService } from '@ui/shared/i18n-shared';
import { CustomRecord } from '@domain/models/custom-record';
import { BUILTIN_UNITS } from '@domain/models/unit';
import { MOCK_ACCOUNT_FILE_IMPORT_CUSTOM } from '@/mocks/accounts.mock';
import { createMockCategoryMlService } from '@/mocks/services.mock';
import {
  buildExcelDateBuffer,
  createCorruptExcelFile,
  createExcelFile,
  EXCEL_IMPORT_MOCK_DATA
} from '@/mocks/excel-workbook.mock';

describe('AccountCreateDialog file import', () => {
  let component: AccountCreateDialog;
  let fixture: ComponentFixture<AccountCreateDialog>;
  let addCustomRecords: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    addCustomRecords = vi.fn().mockResolvedValue(undefined);

    await TestBed.configureTestingModule({
      imports: [AccountCreateDialog, DialogModule, NoopAnimationsModule],
      providers: [
        ImportCustomRecordsUseCase,
        { provide: CreateFinancialAccountUseCase, useValue: { execute: vi.fn() } },
        { provide: CreateCustomAccountUseCase, useValue: { execute: vi.fn().mockResolvedValue(MOCK_ACCOUNT_FILE_IMPORT_CUSTOM) } },
        { provide: CategoryMlService, useValue: createMockCategoryMlService() },
        {
          provide: APP_STORE_TOKEN,
          useValue: {
            units: signal([...BUILTIN_UNITS]),
            addCustomRecords
          }
        }
      ]
    }).compileComponents();

    await TestBed.inject(I18nService).setLanguage('en');

    fixture = TestBed.createComponent(AccountCreateDialog);
    component = fixture.componentInstance;
    component.visible = true;
    component.ngOnChanges({ visible: new SimpleChange(false, true, true) });
    fixture.detectChanges();
    await fixture.whenStable();
  });

  afterEach(() => {
    component.ngOnDestroy();
  });

  it('should store Excel date cells as YYYY-MM-DD when importing a .xlsx or .xls file into a custom account', async () => {
    component['selectKind']('custom');
    component['purposeText'] = 'EV Charging';
    component['proceedFromDetails']();

    const file = createExcelFile(
      'ev-charging.xlsx',
      buildExcelDateBuffer(EXCEL_IMPORT_MOCK_DATA.dateRows, 'xlsx')
    );
    component['onFileSelected'](file);

    await vi.waitFor(() => {
      expect(component['step']()).toBe('mapping');
    });

    component['columnMappings'].set(['date', 'dimension', 'measure']);
    component['measureUnits'].set({ 2: 'EUR' });

    await component['confirm']();

    expect(addCustomRecords).toHaveBeenCalledTimes(1);
    const savedRecords = addCustomRecords.mock.calls[0][0] as readonly CustomRecord[];
    expect(savedRecords.map(record => record.date)).toEqual(['2026-07-01', '2026-07-02']);
  });

  it('should show "This file could not be read", stop analysing, and allow choosing another file when a corrupt file is selected', async () => {
    component['selectKind']('custom');
    component['purposeText'] = 'EV Charging';
    component['proceedFromDetails']();
    fixture.detectChanges();

    component['onFileSelected'](createCorruptExcelFile('broken.xlsx'));

    await vi.waitFor(() => {
      fixture.detectChanges();
      const alert = document.body.querySelector('[role="alert"]');
      expect(alert?.textContent).toContain('This file could not be read');
    });

    expect(component['isAnalyzingFile']()).toBe(false);

    const validFile = createExcelFile(
      'valid.xls',
      buildExcelDateBuffer(EXCEL_IMPORT_MOCK_DATA.dateRows, 'xls')
    );
    component['onFileSelected'](validFile);

    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(component['step']()).toBe('mapping');
    });

    expect(component['fileReadFailed']()).toBe(false);
    expect(document.body.querySelector('[role="alert"]')).toBeNull();
  });
});
