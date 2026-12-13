import { WritableSignal, computed, signal } from '@angular/core';
import { SelectOption } from 'ibid-ui';
import { AccountType, FinancialAccount } from '@domain/models/account';
import { ACCOUNT_NAME_ALIASES } from '@domain/data/templates';
import {
  suggestAccountFromSignature,
  suggestAccountCandidates,
  AccountSuggestion
} from '../../../../domain/services/column-detection-engine';

export interface ImportAccountSetupDependencies {
  readonly accounts: () => FinancialAccount[];
  readonly addAccount: (account: FinancialAccount) => Promise<void>;
  readonly selectedAccountId: WritableSignal<string>;
  readonly translate: (key: string) => string;
}

const ACCOUNT_TYPE_LABEL_KEYS: Readonly<Record<AccountType, string>> = {
  bank_account: 'accountTypeBankAccount',
  credit_card: 'accountTypeCreditCard',
  meal_card: 'accountTypeMealCard',
  investment: 'accountTypeInvestment'
};

export class ImportAccountSetup {
  public readonly showNewAccountForm = signal<boolean>(false);
  public readonly accountSuggestedByAssistant = signal<boolean>(false);
  public readonly accountSuggestionCandidates = signal<readonly AccountSuggestion[]>([]);
  public newAccountName = '';
  public newAccountType: AccountType = 'bank_account';

  public readonly accountTypeOptions = computed<SelectOption<AccountType>[]>(() => {
    const types: AccountType[] = ['bank_account', 'credit_card', 'meal_card', 'investment'];
    return types.map(value => ({ value, label: this.accountTypeLabel(value) }));
  });

  public readonly accountSelectOptions = computed<SelectOption[]>(() =>
    this.dependencies.accounts().map(acc => ({ value: acc.id, label: `${acc.name} (${this.accountTypeLabel(acc.type)})` }))
  );

  public constructor(private readonly dependencies: ImportAccountSetupDependencies) {}

  public reset(): void {
    this.showNewAccountForm.set(false);
    this.newAccountName = '';
    this.newAccountType = 'bank_account';
    this.accountSuggestedByAssistant.set(false);
    this.accountSuggestionCandidates.set([]);
  }

  public accountTypeLabel(type: AccountType): string {
    return this.dependencies.translate(ACCOUNT_TYPE_LABEL_KEYS[type]);
  }

  public suggestFromHeaders(headers: string[]): void {
    this.accountSuggestionCandidates.set([]);
    if (this.newAccountName.trim()) return;

    const suggestion = suggestAccountFromSignature(headers);
    if (suggestion) {
      this.applySuggestion(suggestion);
      return;
    }

    const candidates = suggestAccountCandidates(headers).filter(c => !this.hasAccountNamed(c.name));
    if (candidates.length < 2) return;

    this.accountSuggestionCandidates.set(candidates);
    this.showNewAccountForm.set(true);
  }

  public chooseCandidate(candidate: AccountSuggestion): void {
    this.accountSuggestionCandidates.set([]);
    this.applySuggestion(candidate);
  }

  public changeName(value: string): void {
    this.newAccountName = value;
    this.accountSuggestedByAssistant.set(false);
  }

  public changeType(value: AccountType): void {
    this.newAccountType = value;
    this.accountSuggestedByAssistant.set(false);
  }

  public async createAccount(): Promise<void> {
    if (!this.newAccountName.trim()) return;
    const newAcc: FinancialAccount = {
      id: `acc_${Date.now()}`,
      kind: 'financial',
      name: this.newAccountName.trim(),
      type: this.newAccountType,
      scope: 'individual',
      includeInConsolidatedBalance: true,
      unit: 'EUR',
      updatedAt: Date.now()
    };
    await this.dependencies.addAccount(newAcc);
    this.dependencies.selectedAccountId.set(newAcc.id);
    this.newAccountName = '';
    this.accountSuggestedByAssistant.set(false);
    this.showNewAccountForm.set(false);
  }

  private applySuggestion(suggestion: AccountSuggestion): void {
    if (this.hasAccountNamed(suggestion.name)) return;

    this.newAccountName = suggestion.name;
    this.newAccountType = suggestion.type;
    this.accountSuggestedByAssistant.set(true);
    this.showNewAccountForm.set(true);
  }

  private acceptedNamesFor(name: string): readonly string[] {
    const normalized = name.trim().toLowerCase();
    const aliasGroup = ACCOUNT_NAME_ALIASES.find(group =>
      group.some(alias => alias.trim().toLowerCase() === normalized)
    );
    return aliasGroup ?? [name];
  }

  private hasAccountNamed(name: string): boolean {
    const acceptedNames = this.acceptedNamesFor(name).map(n => n.trim().toLowerCase());
    return this.dependencies.accounts().some(a => acceptedNames.includes(a.name.trim().toLowerCase()));
  }
}
