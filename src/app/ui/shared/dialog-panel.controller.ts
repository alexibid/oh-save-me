import { Dialog, DialogRef } from '@angular/cdk/dialog';
import { TemplateRef } from '@angular/core';

export interface DialogPanelOptions {
  readonly maxWidth: string;
  readonly panelClass: string;
}

export class DialogPanelController {
  private dialogRef?: DialogRef<unknown>;

  public constructor(
    private readonly dialog: Dialog,
    private readonly options: DialogPanelOptions,
    private readonly onClosed: () => void
  ) {}

  public open(template: TemplateRef<unknown> | undefined): void {
    if (!this.dialogRef && template) {
      this.dialogRef = this.dialog.open(template, {
        width: '95vw',
        maxWidth: this.options.maxWidth,
        disableClose: true,
        panelClass: this.options.panelClass
      });
      this.dialogRef.closed.subscribe(() => {
        this.dialogRef = undefined;
        this.onClosed();
      });
    }
  }

  public close(): void {
    if (this.dialogRef) {
      this.dialogRef.close();
      this.dialogRef = undefined;
    }
  }
}
