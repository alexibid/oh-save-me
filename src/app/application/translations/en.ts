import { Translations } from "./translations";
import { coreEn } from './core.en';
import { walletAndDatabaseEn } from './wallet-and-database.en';
import { budgetAndMovementsEn } from './budget-and-movements.en';
import { importAndAccountsEn } from './import-and-accounts.en';
import { insightsEn } from './insights.en';

export const en: Translations = {
    ...coreEn,
    ...walletAndDatabaseEn,
    ...budgetAndMovementsEn,
    ...importAndAccountsEn,
    ...insightsEn,
};
