import type { Meta, StoryObj } from '@storybook/angular';
import { ColumnMapperDialogComponent } from './column-mapper-dialog';

const meta: Meta<ColumnMapperDialogComponent> = { component: ColumnMapperDialogComponent, tags: ['autodocs'] };
export default meta;
export const Primary: StoryObj<ColumnMapperDialogComponent> = {};
export const PendingRequiredMappings: StoryObj<ColumnMapperDialogComponent> = {
  args: {
    fileName: 'test.csv',
    rawRows: [['Date', 'Payee', 'Amount'], ['2026-07-22', 'Market', '-54.30']],
    mappings: ['skip', 'skip', 'skip'],
    requiredFields: [{ role: 'date', label: 'Date' }]
  }
};
