import { Transaction } from '@domain/models/transaction';
import { computeChronologicalBalances } from '@domain/shared/balance-chain-order.utils';

export function calculateAnchoredBalances(
  existingForAccount: readonly Transaction[],
  uniqueTxs: readonly Transaction[],
  anchorBalance: number
): { recalculated: readonly Transaction[]; openingBalance: number } {
  const combined = [...existingForAccount, ...uniqueTxs];
  const totalAmount = combined.reduce((sum, t) => sum + t.amount, 0);
  const openingBalance = Math.round((anchorBalance - totalAmount) * 100) / 100;
  const recalculated = computeChronologicalBalances(combined, openingBalance);

  return { recalculated, openingBalance };
}
