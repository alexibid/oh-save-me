import { WritableSignal } from '@angular/core';
import { CsvParserService } from '@application/csv-parser.service';
import { FileUnreadableError } from '@domain/shared/file-unreadable.error';
import { loadStatement } from './import-file-loader';

export interface ImportFileIntakeDependencies {
  readonly csvParser: CsvParserService;
  readonly loadedFileName: WritableSignal<string>;
  readonly isAnalyzingFile: WritableSignal<boolean>;
  readonly fileReadFailed: WritableSignal<boolean>;
  readonly rawFileRows: WritableSignal<string[][]>;
  readonly fileChecksum: WritableSignal<string>;
  readonly batchFriendlyName: WritableSignal<string>;
  readonly storeFileContent: (content: string | ArrayBuffer | null) => void;
  readonly previewLoaded: (previewRows: string[][]) => void;
}

export class ImportFileIntake {
  public constructor(private readonly dependencies: ImportFileIntakeDependencies) {}

  public select(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (!input.files || input.files.length === 0) return;
    this.selectFile(input.files[0], input);
  }

  public selectFile(file: File, input?: HTMLInputElement): void {
    this.dependencies.fileReadFailed.set(false);
    this.dependencies.loadedFileName.set(file.name);
    this.dependencies.isAnalyzingFile.set(true);

    const nameWithoutExt = file.name.replace(/\.[^/.]+$/, "");
    this.dependencies.batchFriendlyName.set(`${nameWithoutExt} - ${new Date().toLocaleDateString()}`);

    const reader = new FileReader();
    reader.onload = () => this.handleLoadedFile(file.name, reader.result, input);
    reader.onerror = () => this.rejectUnreadableFile(input);
    reader.readAsArrayBuffer(file);
  }

  private async handleLoadedFile(fileName: string, content: unknown, input?: HTMLInputElement): Promise<void> {
    try {
      if (!(content instanceof ArrayBuffer)) throw new FileUnreadableError(fileName);
      const loaded = await loadStatement(this.dependencies.csvParser, fileName, content);
      this.dependencies.storeFileContent(loaded.content);
      this.dependencies.fileChecksum.set(loaded.checksum);
      this.dependencies.rawFileRows.set(loaded.previewRows);
      if (loaded.previewRows.length > 0) {
        this.dependencies.previewLoaded(loaded.previewRows);
      }
      this.dependencies.isAnalyzingFile.set(false);
    } catch {
      this.rejectUnreadableFile(input);
    }
  }

  private rejectUnreadableFile(input?: HTMLInputElement): void {
    this.dependencies.isAnalyzingFile.set(false);
    this.dependencies.loadedFileName.set('');
    this.dependencies.rawFileRows.set([]);
    this.dependencies.storeFileContent(null);
    this.dependencies.fileChecksum.set('');
    this.dependencies.fileReadFailed.set(true);
    if (input) {
      input.value = '';
    }
  }
}
