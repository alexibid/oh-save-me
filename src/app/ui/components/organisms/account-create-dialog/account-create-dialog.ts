import { Component, EventEmitter, Input, Output, OnChanges, OnDestroy, SimpleChanges, inject, ViewChild, TemplateRef, signal, computed } from '@angular/core';

import { FormsModule } from '@angular/forms';
import { Dialog, DialogRef, DialogModule } from '@angular/cdk/dialog';
import { Account, AccountType, AccountScope } from '@domain/models/account';
import { CustomAccountPreset } from '@domain/models/custom-account-preset';
import { CUSTOM_ACCOUNT_PRESETS } from '@domain/data/custom-account-presets';
import { CreateFinancialAccountUseCase } from '@application/use-cases/create-financial-account.use-case';
import { CreateCustomAccountUseCase } from '@application/use-cases/create-custom-account.use-case';
import { ImportCustomRecordsUseCase } from '@application/use-cases/import-custom-records.use-case';
import { CsvParserService } from '@application/csv-parser.service';
import { readNamedExcelRows } from '@application/excel-rows.reader';
import { FileUnreadableError } from '@domain/shared/file-unreadable.error';
import { AppTranslatePipe, I18nService } from '@ui/shared/i18n-shared';
import { ColumnMapperDialogComponent } from '@ui/components/organisms/column-mapper-dialog/column-mapper-dialog';
import { PresetCategoryGroup, groupPresetsByCategory } from './preset-category-grouping';
import { ShareAccessManagerComponent } from '@ui/components/organisms/share-access-manager/share-access-manager';
import { ColumnRole } from '@domain/models/column-role';
import { BottomSheetDialogComponent, ButtonComponent, CheckboxComponent, ChipComponent, FileInputComponent, SegmentOption, SegmentedControlComponent, SelectComponent, SelectOption, TextInputComponent } from 'ibid-ui';

type AccountKind = 'financial' | 'custom';
type WizardStep = 'kind' | 'details' | 'upload' | 'mapping';

@Component({
  selector: 'ohsaveme-account-create-dialog',
  standalone: true,
  imports: [
    FormsModule,
    DialogModule,
    BottomSheetDialogComponent,
    SegmentedControlComponent,
    ButtonComponent,
    CheckboxComponent,
    ChipComponent,
    FileInputComponent,
    SelectComponent,
    TextInputComponent,
    ColumnMapperDialogComponent,
    ShareAccessManagerComponent,
    AppTranslatePipe
],
  templateUrl: './account-create-dialog.html',
  styleUrl: './account-create-dialog.scss'
})
export class AccountCreateDialog implements OnChanges, OnDestroy {
  public sharedWithEmails: readonly string[] = ['shared@example.com'];
  private readonly dialog = inject(Dialog);
  private readonly createFinancialAccount = inject(CreateFinancialAccountUseCase);
  private readonly createCustomAccount = inject(CreateCustomAccountUseCase);
  private readonly importCustomRecords = inject(ImportCustomRecordsUseCase);
  private readonly csvParser = inject(CsvParserService);
  protected readonly i18n = inject(I18nService);

  private dialogRef?: DialogRef<unknown>;

  private openTimeout?: ReturnType<typeof setTimeout>;

  @ViewChild('dialogTemplate') dialogTemplate!: TemplateRef<unknown>;

  @Input({ required: true }) visible = false;
  @Output() visibleChange = new EventEmitter<boolean>();
  @Output() accountCreated = new EventEmitter<Account>();
  @Output() cancelled = new EventEmitter<void>();

  protected readonly step = signal<WizardStep>('kind');
  protected readonly kind = signal<AccountKind>('financial');

  protected accountName = '';
  protected readonly scope = signal<AccountScope>('individual');
  protected readonly includeInConsolidatedBalance = signal<boolean>(true);
  protected readonly accountType = signal<AccountType>('bank_account');

  protected purposeText = '';
  protected readonly selectedPresetId = signal<string | undefined>(undefined);
  protected readonly customAccountPresets: readonly CustomAccountPreset[] = CUSTOM_ACCOUNT_PRESETS;
  private readonly presetSearchSignal = signal<string>('');
  protected get presetSearch(): string { return this.presetSearchSignal(); }
  protected set presetSearch(value: string) { this.presetSearchSignal.set(value); }

  protected readonly loadedFileName = signal<string>('');
  protected readonly isAnalyzingFile = signal<boolean>(false);
  protected readonly fileReadFailed = signal<boolean>(false);
  protected readonly rawFileRows = signal<string[][]>([]);
  protected readonly columnMappings = signal<ColumnRole[]>([]);
  protected readonly measureUnits = signal<Record<number, string>>({});

  protected readonly kindOptions = computed<SegmentOption[]>(() => [
    { value: 'financial', label: this.i18n.translate('accountCreateKindFinancial') },
    { value: 'custom', label: this.i18n.translate('accountCreateKindCustom') }
  ]);

  protected readonly scopeOptions = computed<SegmentOption[]>(() => [
    { value: 'individual', label: this.i18n.translate('accountCreateScopeIndividual') },
    { value: 'joint', label: this.i18n.translate('accountCreateScopeJoint') }
  ]);

  protected readonly accountTypeOptions = computed<SelectOption<AccountType>[]>(() => [
    { value: 'bank_account', label: this.i18n.translate('accountTypeBankAccount') },
    { value: 'credit_card', label: this.i18n.translate('accountTypeCreditCard') },
    { value: 'meal_card', label: this.i18n.translate('accountTypeMealCard') },
    { value: 'investment', label: this.i18n.translate('accountTypeInvestment') }
  ]);

  protected isConfirmDisabled(): boolean {
    return this.kind() === 'financial' ? !this.accountName.trim() : !this.purposeText.trim();
  }

  ngOnChanges(changes: SimpleChanges) {
    if (changes['visible']) {
      if (this.visible) {
        this.resetState();
        if (this.openTimeout) clearTimeout(this.openTimeout);
        this.openTimeout = setTimeout(() => this.openDialog());
      } else {
        this.closeDialog();
      }
    }
  }

  ngOnDestroy() {
    if (this.openTimeout) clearTimeout(this.openTimeout);
    this.closeDialog();
  }

  private resetState(): void {

    this.step.set('kind');
    this.kind.set('financial');
    this.accountName = '';
    this.scope.set('individual');
    this.includeInConsolidatedBalance.set(true);
    this.accountType.set('bank_account');
    this.purposeText = '';
    this.selectedPresetId.set(undefined);
    this.presetSearch = '';
    this.loadedFileName.set('');
    this.isAnalyzingFile.set(false);
    this.fileReadFailed.set(false);
    this.rawFileRows.set([]);
    this.columnMappings.set([]);
    this.measureUnits.set({});
  }

  private openDialog(): void {
    if (!this.dialogRef && this.dialogTemplate) {
      this.dialogRef = this.dialog.open(this.dialogTemplate, {
        width: '95vw',
        maxWidth: '480px',
        disableClose: true,
        panelClass: 'o-account-create-dialog-panel'
      });
      this.dialogRef.closed.subscribe(() => {

        this.dialogRef = undefined;
        this.visibleChange.emit(false);
      });
    }
  }

  private closeDialog(): void {
    if (this.dialogRef) {
      this.dialogRef.close();
      this.dialogRef = undefined;
    }
  }

  protected selectKind(value: string): void {
    this.kind.set(value === 'custom' ? 'custom' : 'financial');
  }

  protected selectScope(value: string): void {
    this.scope.set(value === 'joint' ? 'joint' : 'individual');
  }

  protected readonly groupedPresets = computed<readonly PresetCategoryGroup[]>(() =>
    groupPresetsByCategory(this.customAccountPresets, this.presetSearchSignal())
  );

  protected selectPreset(preset: CustomAccountPreset): void {
    this.selectedPresetId.set(preset.id);
    this.purposeText = preset.label;
  }

  protected selectOtherPreset(): void {
    this.selectedPresetId.set(undefined);
    this.purposeText = '';
  }

  protected goToDetails(): void {
    this.step.set('details');
  }

  protected goBackToKind(): void {
    this.step.set('kind');
  }

  protected proceedFromDetails(): void {
    if (this.isConfirmDisabled()) return;
    if (this.kind() === 'custom') {
      this.step.set('upload');
    } else {
      void this.confirm();
    }
  }

  protected onFileSelected(file: File): void {
    this.fileReadFailed.set(false);
    this.loadedFileName.set(file.name);
    this.isAnalyzingFile.set(true);

    const reader = new FileReader();
    reader.onload = () => this.handleLoadedFile(file.name, reader.result);
    reader.onerror = () => this.rejectUnreadableFile();
    reader.readAsArrayBuffer(file);
  }

  private handleLoadedFile(fileName: string, content: unknown): void {
    try {
      if (!(content instanceof ArrayBuffer)) throw new FileUnreadableError(fileName);
      this.applyParsedRows(this.parseRows(fileName, content));
    } catch {
      this.rejectUnreadableFile();
    }
  }

  private parseRows(fileName: string, buffer: ArrayBuffer): string[][] {
    const nameLower = fileName.toLowerCase();
    if (nameLower.endsWith('.xlsx') || nameLower.endsWith('.xls')) {
      return readNamedExcelRows(fileName, buffer);
    }
    const content = this.csvParser.decodeText(buffer);
    return this.csvParser.getRawCsvLines(content, Infinity).rows;
  }

  private rejectUnreadableFile(): void {
    this.isAnalyzingFile.set(false);
    this.loadedFileName.set('');
    this.rawFileRows.set([]);
    this.fileReadFailed.set(true);
  }

  private applyParsedRows(rows: string[][]): void {
    this.rawFileRows.set(rows);
    this.isAnalyzingFile.set(false);
    this.step.set('mapping');
  }

  protected goBackToUpload(): void {
    this.step.set('upload');
  }

  protected skipUpload(): void {
    this.rawFileRows.set([]);
    void this.confirm();
  }

  protected async confirm(): Promise<void> {
    if (this.isConfirmDisabled()) return;

    if (this.kind() === 'financial') {
      const account = await this.createFinancialAccount.execute({
        name: this.accountName,
        type: this.accountType(),
        scope: this.scope(),
        includeInConsolidatedBalance: this.includeInConsolidatedBalance()
      });
      this.accountCreated.emit(account);
      this.closeDialog();
      return;
    }

    const account = await this.createCustomAccount.execute({
      name: this.purposeText,
      purpose: this.purposeText,
      presetId: this.selectedPresetId()
    });

    const rows = this.rawFileRows();
    if (rows.length > 1) {
      await this.importCustomRecords.execute({
        accountId: account.id,
        headers: rows[0],
        rows: rows.slice(1),
        columnRoles: this.columnMappings(),
        measureUnits: this.measureUnits()
      });
    }

    this.accountCreated.emit(account);
    this.closeDialog();
  }

  protected onCancel(): void {
    this.closeDialog();
    this.cancelled.emit();
  }
}
