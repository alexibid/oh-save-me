import type { Meta, StoryObj } from '@storybook/angular';
import { CategorySelectComponent } from './category-select';
import { CategoryInfo } from '@domain/models/category';

const meta: Meta<CategorySelectComponent> = { component: CategorySelectComponent, tags: ['autodocs'] };
export default meta;

const categories: CategoryInfo[] = [
  { id: 'Groceries', name: 'Groceries', color: '#10b981', icon: 'category-groceries' },
  { id: 'Transport', name: 'Transport', color: '#f59e0b', icon: 'category-transport' },
  { id: 'Travel', name: 'Travel', color: '#3b82f6', icon: 'category-travel' }
];

export const Primary: StoryObj<CategorySelectComponent> = {
  render: () => ({
    props: { categories, selectedCategory: 'Groceries' },
    template: `
      <ohsaveme-category-select [categories]="categories" [selectedCategory]="selectedCategory" />
    `
  })
};
