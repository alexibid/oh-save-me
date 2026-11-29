import type { Meta, StoryObj } from '@storybook/angular';
import { Sidenav } from './sidenav';

const meta: Meta<Sidenav> = { component: Sidenav, tags: ['autodocs'] };
export default meta;
export const Primary: StoryObj<Sidenav> = {
  render: () => ({
    template: `<ohsaveme-sidenav [open]="true" />`
  })
};
