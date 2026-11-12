import type { Bank } from '../cvu/cvu.types.js';
import { BankMode } from './demo.types.js';

export class DemoService {
  private readonly modes = new Map<Bank, BankMode>();

  setMode(bank: Bank, mode: BankMode): void {
    this.modes.set(bank, mode);
  }

  isDown(bank: Bank): boolean {
    return this.modes.get(bank) === BankMode.Down;
  }

  isSlow(bank: Bank): boolean {
    return this.modes.get(bank) === BankMode.Slow;
  }

  isThrottled(bank: Bank): boolean {
    return this.modes.get(bank) === BankMode.Throttled;
  }
}
