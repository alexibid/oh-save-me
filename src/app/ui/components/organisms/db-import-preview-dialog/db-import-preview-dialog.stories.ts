import { DIALOG_DATA } from '@angular/cdk/dialog';
import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular-vite';
import { DbImportPreviewDialogComponent, DbImportPreviewDialogData } from './db-import-preview-dialog';

const dialogData: DbImportPreviewDialogData = {
  preview: {
    accountsToImport: [],
    categoriesToImport: [
      { id: 'Pets', name: 'Pets', color: '#ec4899', icon: 'label' }
    ],
    budgetsToImport: [],
    customRecordsToImport: [],
    transactionsToImport: [
      { id: 't1', date: '2026-08-10', description: 'Continente Bom Dia', amount: -42.3, category: 'Groceries' },
      { id: 't2', date: '2026-08-09', description: 'Salário Agosto', amount: 1800, category: 'Salary' }
    ],
    skippedCounts: { accounts: 0, categories: 0, budgets: 0, customRecords: 0, transactions: 3 }
  }
};

const meta: Meta<DbImportPreviewDialogComponent> = {
  component: DbImportPreviewDialogComponent,
  tags: ['autodocs'],
  decorators: [moduleMetadata({ providers: [{ provide: DIALOG_DATA, useValue: dialogData }] })]
};
export default meta;
export const Primary: StoryObj<DbImportPreviewDialogComponent> = {
  render: () => ({
    template: `<ohsaveme-db-import-preview-dialog />`
  })
};
