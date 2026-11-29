import type { Meta, StoryObj } from '@storybook/angular';
import { AssistantPeekCardComponent } from './assistant-peek-card';
import { AssistantCard } from '@domain/models/assistant-card.model';

const meta: Meta<AssistantPeekCardComponent> = { component: AssistantPeekCardComponent, tags: ['autodocs'] };
export default meta;

const suggestion: AssistantCard = {
  id: 'category_overspend_Groceries',
  kind: 'category_overspend',
  icon: 'status-warning',
  question: 'Ultrapassaste o orçamento de Supermercado',
  subtext: 'Queres ver o detalhe?',
  filter: { categoryId: 'Groceries', overspend: true },
  route: '/movements',
  action: null
};

export const Primary: StoryObj<AssistantPeekCardComponent> = {
  args: { suggestion, depth: 0 }
};
