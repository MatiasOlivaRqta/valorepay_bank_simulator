import { describe, expect, it } from 'vitest';
import { checkDigit, generateCvu } from '../../../src/modules/cvu/cvu.service';

describe('checkDigit', () => {
  it('computes the BCRA check digit for a 7-digit block', () => {
    expect(checkDigit('0001234')).toBe(2);
    expect(checkDigit('0000003')).toBe(1);
  });

  it('computes the BCRA check digit for a 13-digit block', () => {
    expect(checkDigit('0123456789012')).toBe(6);
  });
});

describe('generateCvu', () => {
  it('returns 22 digits with the PSP block first and valid check digits', () => {
    const cvu = generateCvu('1234');

    expect(cvu).toMatch(/^\d{22}$/);
    expect(cvu.slice(0, 8)).toBe('00012342');
    expect(cvu[8]).toBe('0');
    expect(Number(cvu[21])).toBe(checkDigit(cvu.slice(8, 21)));
  });

  it('generates a different account block each time', () => {
    expect(generateCvu('1234')).not.toBe(generateCvu('1234'));
  });
});
