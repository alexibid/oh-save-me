import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges, inject, ViewChild, TemplateRef, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Dialog, DialogModule } from '@angular/cdk/dialog';
import { CsvParserService } from '@application/csv-parser.service';
import { useStore } from '@application/app-store';
import { FinancialAccount, AccountType, isFinancialAccount } from '@domain/models/account';
import { Transaction } from '@domain/models/transaction';
import { MAPPING_RULE_REPOSITORY_TOKEN } from '@application/tokens';
import { I18N_SHARED, I18nService } from '@ui/shared/i18n-shared';
import { AccountSuggestion } from '../../../../domain/services/column-detection-engine';
import { ImportAccountSetup } from './import-account-setup';
import { ImportColumnMapping } from './import-column-mapping';
import { ImportFileIntake } from './import-file-intake';
import { DialogPanelController } from '@ui/shared/dialog-panel.controller';
import { createRequiredColumnsView } from './import-required-columns.view';
import { createStatementBalanceView, suggestBalanceFromRows } from './import-statement-balance.view';
import { parseStatement, summarizeImport, applyCategoryUpdates, attachAccount, CategoryUpdate } from './import-statement-analysis';
import { PersistMappingCorrectionUseCase } from '@application/use-cases/persist-mapping-correction.use-case';
import { CommitImportBatchUseCase } from '@application/use-cases/commit-import-batch.use-case';
import { ColumnClassifierService } from '@application/services/column-classifier.service';
import { DriveSyncCoordinatorService } from '@application/services/drive-sync-coordinator.service';
import { ColumnMapperDialogComponent } from '@ui/components/organisms/column-mapper-dialog/column-mapper-dialog';
import { ColumnRole } from '@domain/models/column-role';
import { TransactionsTableComponent } from '@ui/components/organisms/transactions-table/transactions-table';
import { buildColumnMappingObject } from './import-assistant-engine';
import { BottomSheetDialogComponent, ButtonComponent, FileInputComponent, IconComponent, SelectComponent, TextInputComponent } from 'ibid-ui';

@Component({
  selector: 'ohsaveme-import-assistant-dialog',
  standalone: true,
  imports: [CommonModule, FormsModule, DialogModule, IconComponent, BottomSheetDialogComponent, ColumnMapperDialogComponent, TransactionsTableComponent, SelectComponent, ButtonComponent, FileInputComponent, TextInputComponent, ...I18N_SHARED],
  templateUrl: './import-assistant-dialog.html',
  styleUrls: ['./import-assistant-dialog.scss', './import-assistant-atoms.scss']
})
export class ImportAssistantDialog implements OnChanges {
  private readonly panel = new DialogPanelController(
    inject(Dialog),
    { maxWidth: '700px', panelClass: 'o-import-assistant-dialog-panel' },
    () => this.visibleChange.emit(false)
  );
  private readonly csvParser = inject(CsvParserService);
  protected readonly store = useStore();
  private readonly commitImportBatch = inject(CommitImportBatchUseCase);
  private readonly driveSyncCoordinator = inject(DriveSyncCoordinatorService);
  protected readonly i18n = inject(I18nService);

  @ViewChild('dialogTemplate') dialogTemplate!: TemplateRef<unknown>;

  @Input({ required: true }) visible = false;
  @Input() initialFileEvent: Event | null = null;
  @Output() visibleChange = new EventEmitter<boolean>();
  @Output() importCompleted = new EventEmitter<void>();
  @Output() triageReady = new EventEmitter<Transaction[]>();

  protected currentStep = signal<number>(1);
  protected selectedAccountId = signal<string>('');
  protected batchFriendlyName = signal<string>('');

  protected isAnalyzingFile = signal<boolean>(false);
  protected readonly fileReadFailed = signal<boolean>(false);
  private readonly columnMapping = new ImportColumnMapping({
    accountType: () => this.selectedAccount()?.type ?? 'bank_account',
    mappingRuleRepository: inject(MAPPING_RULE_REPOSITORY_TOKEN, { optional: true }),
    persistMappingCorrection: inject(PersistMappingCorrectionUseCase),
    columnClassifierService: inject(ColumnClassifierService)
  });
  protected readonly detectedMapping = this.columnMapping.detectedMapping;
  protected readonly showMapperManually = this.columnMapping.showMapperManually;

  protected fileContent: string | ArrayBuffer | null = null;
  protected loadedFileName = signal<string>('');
  protected fileChecksum = signal<string>('');

  protected parsedTransactions = signal<Transaction[]>([]);
  protected startDateStr = signal<string>('');
  protected endDateStr = signal<string>('');
  protected hasOverlap = signal<boolean>(false);
  protected isDuplicateFile = signal<boolean>(false);
  protected readonly columnMappings = this.columnMapping.columnMappings;
  protected hasBalanceColumn = computed(() => {
    return this.parsedTransactions().some(t => t.balance !== undefined && t.balance !== null);
  });

  protected statementBalanceInput = signal<string>('');
  protected statementBalanceSuggestedByAssistant = signal<boolean>(false);
  protected readonly selectedAccount = computed(() => this.accounts.find(a => a.id === this.selectedAccountId()));
  private readonly statementBalanceView = createStatementBalanceView({
    statementBalanceInput: this.statementBalanceInput,
    selectedAccount: this.selectedAccount,
    parsedTransactions: this.parsedTransactions,
    storedTransactions: this.store.transactions
  });
  protected readonly statementBalance = this.statementBalanceView.statementBalance;
  protected readonly isStatementBalanceRequired = this.statementBalanceView.isStatementBalanceRequired;
  protected readonly categoryOptions = computed(() => this.store.categories());
  protected readonly previewWithBalance = this.statementBalanceView.previewWithBalance;
  private readonly requiredColumnsView = createRequiredColumnsView({
    selectedAccount: this.selectedAccount,
    columnMappings: this.columnMappings,
    detectedMapping: this.detectedMapping,
    isStatementBalanceRequired: this.isStatementBalanceRequired,
    statementBalance: this.statementBalance,
    translate: key => this.i18n.translate(key)
  });
  protected readonly isStep2Invalid = this.requiredColumnsView.isStep2Invalid;
  protected readonly missingRequiredColumns = this.requiredColumnsView.missingRequiredColumns;
  protected readonly requiredFieldsForMapper = this.requiredColumnsView.requiredFieldsForMapper;
  protected readonly detectionNeedsReview = this.requiredColumnsView.detectionNeedsReview;

  private readonly accountSetup = new ImportAccountSetup({
    accounts: () => this.accounts,
    addAccount: account => this.store.addAccount(account),
    selectedAccountId: this.selectedAccountId,
    translate: key => this.i18n.translate(key)
  });
  protected readonly showNewAccountForm = this.accountSetup.showNewAccountForm;
  protected readonly accountSuggestedByAssistant = this.accountSetup.accountSuggestedByAssistant;
  protected readonly accountSuggestionCandidates = this.accountSetup.accountSuggestionCandidates;
  protected readonly accountTypeOptions = this.accountSetup.accountTypeOptions;
  protected readonly accountSelectOptions = this.accountSetup.accountSelectOptions;

  protected get newAccountName(): string { return this.accountSetup.newAccountName; }
  protected set newAccountName(value: string) { this.accountSetup.newAccountName = value; }
  protected get newAccountType(): AccountType { return this.accountSetup.newAccountType; }
  protected set newAccountType(value: AccountType) { this.accountSetup.newAccountType = value; }

  protected rawFileRows = signal<string[][]>([]);
  private readonly fileIntake = new ImportFileIntake({
    csvParser: this.csvParser,
    loadedFileName: this.loadedFileName,
    isAnalyzingFile: this.isAnalyzingFile,
    fileReadFailed: this.fileReadFailed,
    rawFileRows: this.rawFileRows,
    fileChecksum: this.fileChecksum,
    batchFriendlyName: this.batchFriendlyName,
    storeFileContent: content => { this.fileContent = content; },
    previewLoaded: rows => this.applyAutoDetectedMapping(rows[0], rows.slice(1))
  });

  ngOnChanges(changes: SimpleChanges) {
    if (changes['visible']) {
      if (this.visible) {
        this.resetState();
        setTimeout(() => this.panel.open(this.dialogTemplate));
      } else {
        this.panel.close();
      }
    }
    if (changes['initialFileEvent'] && this.initialFileEvent) {
      this.fileIntake.select(this.initialFileEvent);
    }
  }

  private resetState() {
    this.currentStep.set(1);
    this.selectedAccountId.set(this.store.accounts().length > 0 ? this.store.accounts()[0].id : '');
    this.loadedFileName.set('');
    this.fileContent = null;
    this.fileChecksum.set('');
    this.parsedTransactions.set([]);
    this.startDateStr.set('');
    this.endDateStr.set('');
    this.hasOverlap.set(false);
    this.isDuplicateFile.set(false);
    this.batchFriendlyName.set('');
    this.statementBalanceInput.set('');
    this.statementBalanceSuggestedByAssistant.set(false);
    this.isAnalyzingFile.set(false);
    this.fileReadFailed.set(false);
    this.columnMapping.reset();
    this.accountSetup.reset();
  }

  protected get accounts(): FinancialAccount[] {
    return this.store.accounts().filter(isFinancialAccount);
  }

  protected onFileSelected(file: File) {
    this.fileIntake.selectFile(file);
  }

  protected applyAutoDetectedMapping(headers: string[], sampleRows: string[][]): void {
    this.columnMapping.autoDetect(headers, sampleRows);
    this.accountSetup.suggestFromHeaders(headers);
  }

  protected chooseAccountCandidate(candidate: AccountSuggestion): void {
    this.accountSetup.chooseCandidate(candidate);
  }

  private suggestStatementBalance(dataRows: readonly string[][]): void {
    if (!this.isStatementBalanceRequired() || this.statementBalanceInput().trim()) return;

    const suggested = suggestBalanceFromRows(this.detectedMapping(), dataRows);
    if (suggested === undefined) return;

    this.statementBalanceInput.set(String(suggested));
    this.statementBalanceSuggestedByAssistant.set(true);
  }

  protected onStatementBalanceChange(value: string): void {
    this.statementBalanceInput.set(value);
    this.statementBalanceSuggestedByAssistant.set(false);
  }

  protected accountTypeLabel(type: AccountType): string {
    return this.accountSetup.accountTypeLabel(type);
  }

  protected onNewAccountNameChange(value: string): void {
    this.accountSetup.changeName(value);
  }

  protected onNewAccountTypeChange(value: AccountType): void {
    this.accountSetup.changeType(value);
  }

  protected proceedToStep3() {
    if (this.detectionNeedsReview() || this.showMapperManually()) {
      this.columnMapping.learnCorrection(this.rawFileRows());
    }
    this.currentStep.set(3);
  }

  protected onStep2RoleChange(colIndex: number, event: Event) {
    const select = event.target as HTMLSelectElement;
    this.columnMapping.reassignRole(colIndex, select.value as ColumnRole);
    this.analyzeFile();
  }

  protected createNewAccount(): Promise<void> {
    return this.accountSetup.createAccount();
  }

  protected async analyzeFile(): Promise<void> {
    if (!this.fileContent || !this.selectedAccountId()) return;

    const mapping = buildColumnMappingObject(this.columnMappings());
    const { transactions, dataRows } = await parseStatement(
      this.csvParser, this.loadedFileName(), this.fileContent, mapping, this.selectedAccountId()
    );

    const mappedTxs = attachAccount(transactions, this.selectedAccountId(), this.selectedAccount()?.name);

    this.parsedTransactions.set(mappedTxs);
    this.applyImportSummary(mappedTxs);
    this.suggestStatementBalance(dataRows);
    this.currentStep.set(2);
  }

  private applyImportSummary(mappedTxs: readonly Transaction[]): void {
    const summary = summarizeImport(mappedTxs, this.store.importBatches(), this.selectedAccountId(), this.fileChecksum());
    this.startDateStr.set(summary.startDate);
    this.endDateStr.set(summary.endDate);
    this.isDuplicateFile.set(summary.isDuplicateFile);
    this.hasOverlap.set(summary.hasOverlap);
  }

  protected async confirmAndProcess() {
    const rawTxs = this.parsedTransactions();
    if (rawTxs.length === 0) return;

    const uniqueTxs = await this.commitImportBatch.execute({
      name: this.batchFriendlyName().trim() || 'Extrato Importado',
      startDate: this.startDateStr(),
      endDate: this.endDateStr(),
      accountId: this.selectedAccountId(),
      fileChecksum: this.fileChecksum(),
      transactions: rawTxs,
      account: this.selectedAccount(),
      anchorBalance: this.statementBalance()
    });

    this.importCompleted.emit();
    this.panel.close();

    if (uniqueTxs.length > 0) {
      void this.driveSyncCoordinator.uploadIngestedImportBatch(
        this.loadedFileName() || 'statement.csv',
        uniqueTxs,
        this.selectedAccount()?.name
      );
      this.triageReady.emit(uniqueTxs);
    }
  }

  protected cancel() {
    this.panel.close();
  }

  protected onPreviewCategoryApplied(event: { readonly updatedTransactions: ReadonlyArray<CategoryUpdate> }): void {
    this.parsedTransactions.set(applyCategoryUpdates(this.parsedTransactions(), event.updatedTransactions));
  }
}
