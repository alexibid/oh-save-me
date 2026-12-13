import { en } from './en';
import { pt } from './pt';
import { CoreTranslations } from './core.types';
import { WalletAndDatabaseTranslations } from './wallet-and-database.types';
import { BudgetAndMovementsTranslations } from './budget-and-movements.types';
import { ImportAndAccountsTranslations } from './import-and-accounts.types';
import { InsightsTranslations } from './insights.types';

export const TRANSLATIONS = { en, pt };

export type Translations =
  CoreTranslations &
  WalletAndDatabaseTranslations &
  BudgetAndMovementsTranslations &
  ImportAndAccountsTranslations &
  InsightsTranslations;
