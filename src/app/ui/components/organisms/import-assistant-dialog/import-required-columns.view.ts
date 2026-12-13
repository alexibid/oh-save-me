import { Signal, computed } from '@angular/core';
import { ACCOUNT_TYPE_REQUIRED_FIELDS } from '@domain/data/templates';
import { FinancialAccount } from '@domain/models/account';
import { DetectedMapping } from '@domain/models/column-mapping';
import { ColumnRole } from '@domain/models/column-role';
import { isFieldConfidentlyDetected, isRequiredFieldSatisfied } from './import-assistant-engine';

export interface RequiredColumnsSources {
  readonly selectedAccount: Signal<FinancialAccount | undefined>;
  readonly columnMappings: Signal<ColumnRole[]>;
  readonly detectedMapping: Signal<DetectedMapping>;
  readonly isStatementBalanceRequired: Signal<boolean>;
  readonly statementBalance: Signal<number | null>;
  readonly translate: (key: string) => string;
}

export interface RequiredColumnsView {
  readonly isStep2Invalid: Signal<boolean>;
  readonly missingRequiredColumns: Signal<string[]>;
  readonly requiredFieldsForMapper: Signal<{ role: ColumnRole; label: string }[]>;
  readonly detectionNeedsReview: Signal<boolean>;
}

const FIELD_LABEL_KEYS: Readonly<Record<string, string>> = {
  date: 'colRoleDate',
  desc: 'colRoleDesc',
  amount: 'colRoleAmount',
  debit: 'colRoleDebit',
  credit: 'colRoleCredit',
  balance: 'colRoleBalance',
  symbol: 'colRoleSymbol',
  shares: 'colRoleShares',
  price: 'colRolePrice',
  fee: 'colRoleFee',
  tax: 'colRoleTax',
  investmentType: 'colRoleInvestmentType'
};

export function createRequiredColumnsView(sources: RequiredColumnsSources): RequiredColumnsView {
  const requiredFieldLabel = (field: string): string => {
    const key = FIELD_LABEL_KEYS[field];
    return key ? sources.translate(key) : field;
  };

  const isStep2Invalid = computed(() => {
    const selectedAcc = sources.selectedAccount();
    if (!selectedAcc) return false;
    const required = ACCOUNT_TYPE_REQUIRED_FIELDS[selectedAcc.type] ?? [];
    const mappingArr = sources.columnMappings();
    const missingMapping = required.some(field => !isRequiredFieldSatisfied(field, mappingArr));
    if (missingMapping) return true;
    return sources.isStatementBalanceRequired() && sources.statementBalance() === null;
  });

  const missingRequiredColumns = computed(() => {
    const selectedAcc = sources.selectedAccount();
    if (!selectedAcc) return [];
    const required = ACCOUNT_TYPE_REQUIRED_FIELDS[selectedAcc.type] ?? [];
    if (required.length === 0) return [];
    const mappingArr = sources.columnMappings();
    return required
      .filter(field => !isRequiredFieldSatisfied(field, mappingArr))
      .map(field => requiredFieldLabel(field));
  });

  const requiredFieldsForMapper = computed<{ role: ColumnRole; label: string }[]>(() => {
    const selectedAcc = sources.selectedAccount();
    const required = selectedAcc ? (ACCOUNT_TYPE_REQUIRED_FIELDS[selectedAcc.type] ?? []) : ['date', 'desc', 'amount'];
    const mappingArr = sources.columnMappings();
    return required
      .filter(role => role !== 'amount' || !isRequiredFieldSatisfied('amount', mappingArr))
      .filter(role => role !== 'credit' || !isRequiredFieldSatisfied('credit', mappingArr))
      .map(role => ({ role: role as ColumnRole, label: requiredFieldLabel(role) }));
  });

  const detectionNeedsReview = computed<boolean>(() => {
    const accountType = sources.selectedAccount()?.type ?? 'bank_account';
    const required = ACCOUNT_TYPE_REQUIRED_FIELDS[accountType] ?? [];
    const mapping = sources.detectedMapping();
    return required.some(field => !isFieldConfidentlyDetected(field, mapping));
  });

  return { isStep2Invalid, missingRequiredColumns, requiredFieldsForMapper, detectionNeedsReview };
}
