export class FileUnreadableError extends Error {
  public constructor(public readonly fileName: string) {
    super(`File could not be read: ${fileName}`);
    this.name = 'FileUnreadableError';
  }
}
