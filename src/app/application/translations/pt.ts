import { Translations } from "./translations";
import { corePt } from './core.pt';
import { walletAndDatabasePt } from './wallet-and-database.pt';
import { budgetAndMovementsPt } from './budget-and-movements.pt';
import { importAndAccountsPt } from './import-and-accounts.pt';
import { insightsPt } from './insights.pt';

export const pt: Translations = {
    ...corePt,
    ...walletAndDatabasePt,
    ...budgetAndMovementsPt,
    ...importAndAccountsPt,
    ...insightsPt,
};
