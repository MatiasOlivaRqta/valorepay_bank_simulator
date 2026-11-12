import { describe, expect, it } from 'vitest';
import { Bank } from '../../../src/modules/cvu/cvu.types';
import { DemoService } from '../../../src/modules/demo/demo.service';
import { BankMode } from '../../../src/modules/demo/demo.types';

describe('DemoService', () => {
  it('starts every bank up', () => {
    const service = new DemoService();

    expect(service.isDown(Bank.A)).toBe(false);
    expect(service.isDown(Bank.B)).toBe(false);
  });

  it('puts a bank down without affecting the other', () => {
    const service = new DemoService();

    service.setMode(Bank.A, BankMode.Down);

    expect(service.isDown(Bank.A)).toBe(true);
    expect(service.isDown(Bank.B)).toBe(false);
  });

  it('puts a bank in slow mode without marking it down or affecting the other', () => {
    const service = new DemoService();

    service.setMode(Bank.A, BankMode.Slow);

    expect(service.isSlow(Bank.A)).toBe(true);
    expect(service.isDown(Bank.A)).toBe(false);
    expect(service.isSlow(Bank.B)).toBe(false);
  });

  it('brings a bank back up', () => {
    const service = new DemoService();
    service.setMode(Bank.A, BankMode.Down);

    service.setMode(Bank.A, BankMode.Up);

    expect(service.isDown(Bank.A)).toBe(false);
  });
});
