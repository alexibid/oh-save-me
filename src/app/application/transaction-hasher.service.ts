import { Injectable } from '@angular/core';

@Injectable({
  providedIn: 'root',
})
export class TransactionHasher {
  public async calculateChecksum(content: string | ArrayBuffer): Promise<string> {
    if (content instanceof ArrayBuffer) {
      return 'buf_' + await this.sha256Hex(content);
    }
    return 'str_' + await this.sha256Hex(content || '');
  }

  public async generateHash(
    date: string,
    description: string,
    amount: number,
    accountId = 'default_account',
    occurrence = 0
  ): Promise<string> {
    const str = `${date}|${description}|${amount}|${accountId}|${occurrence}`;
    return 'tx_' + await this.sha256Hex(str);
  }

  private async sha256Hex(input: string | ArrayBuffer): Promise<string> {
    const data = typeof input === 'string' ? new TextEncoder().encode(input) : input;
    const digest = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');
  }
}
