import { describe, expect, it } from 'vitest';
import { completionDelayInMs } from '../../../src/modules/transfer/transfer.service';

describe('completionDelayInMs', () => {
  it('returns the minimum delay for the lowest random value', () => {
    expect(completionDelayInMs(0, 5000, 15000)).toBe(5000);
  });

  it('returns the maximum delay for the highest random value', () => {
    expect(completionDelayInMs(0.9999999, 5000, 15000)).toBe(15000);
  });

  it('stays within 5 and 15 seconds for a middle random value', () => {
    const delay = completionDelayInMs(0.5, 5000, 15000);

    expect(delay).toBeGreaterThanOrEqual(5000);
    expect(delay).toBeLessThanOrEqual(15000);
  });
});
