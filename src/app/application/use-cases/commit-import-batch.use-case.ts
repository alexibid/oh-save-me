import { Injectable, inject } from '@angular/core';
import { useStore } from '@application/app-store';
import { TRANSACTION_REPOSITORY_TOKEN } from '@application/tokens';
import { FinancialAccount } from '@domain/models/account';
import { ImportBatch } from '@domain/models/import-batch';
import { Transaction } from '@domain/models/transaction';
import { LinkInternalTransfersUseCase } from '@application/use-cases/link-internal-transfers.use-case';
import { calculateAnchoredBalances } from '@domain/shared/anchored-balance.utils';

export interface CommitImportBatchInput {
  readonly name: string;
  readonly startDate: string;
  readonly endDate: string;
  readonly fileChecksum: string;
  readonly accountId: string;
  readonly transactions: readonly Transaction[];
  readonly account: FinancialAccount | undefined;
  readonly anchorBalance: number | null;
}

@Injectable({
  providedIn: 'root'
})
export class CommitImportBatchUseCase {
  private readonly store = useStore();
  private readonly transactionRepository = inject(TRANSACTION_REPOSITORY_TOKEN);
  private readonly linkInternalTransfers = inject(LinkInternalTransfersUseCase);

  async execute(input: CommitImportBatchInput): Promise<Transaction[]> {
    const batchId = `batch_${Date.now()}`;
    const batch: ImportBatch = {
      id: batchId,
      name: input.name,
      importDate: new Date().toISOString(),
      startDate: input.startDate,
      endDate: input.endDate,
      accountId: input.accountId,
      transactionCount: input.transactions.length,
      fileChecksum: input.fileChecksum,
      updatedAt: Date.now()
    };
    await this.store.addImportBatch(batch);

    const finalTxs = input.transactions.map(tx => ({
      ...tx,
      importBatchId: batchId,
      pendingReview: tx.category === 'Others'
    }));

    const existingHashes = new Set(this.store.transactions().filter(t => t.accountId === input.accountId).map(t => t.id));
    const uniqueTxs = finalTxs.filter(tx => !existingHashes.has(tx.id));

    if (uniqueTxs.length > 0) {
      await this.persistUniqueTransactions(uniqueTxs, input.account, input.anchorBalance);
    }

    await this.linkInternalTransfers.execute();
    return uniqueTxs;
  }

  private async persistUniqueTransactions(
    uniqueTxs: Transaction[],
    account: FinancialAccount | undefined,
    anchorBalance: number | null
  ): Promise<void> {
    if (account && account.type === 'bank_account' && anchorBalance !== null) {
      const current = this.store.transactions();
      const otherAccountsTxs = current.filter(t => t.accountId !== account.id);
      const existingForAccount = current.filter(t => t.accountId === account.id);

      const { recalculated, openingBalance } = calculateAnchoredBalances(existingForAccount, uniqueTxs, anchorBalance);

      this.store.setTransactions([...recalculated, ...otherAccountsTxs]);
      await this.transactionRepository.saveAll(recalculated);
      await this.store.updateAccount({ ...account, openingBalance, updatedAt: Date.now() });
    } else {
      const current = [...this.store.transactions()];
      this.store.setTransactions([...uniqueTxs, ...current]);
      await this.transactionRepository.saveAll(uniqueTxs);
    }
  }
}
