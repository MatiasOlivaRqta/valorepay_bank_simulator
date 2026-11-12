import { afterEach, describe, expect, it, vi } from 'vitest';
import { logger } from '../../../src/config/logger';
import { startBackgroundWorker } from '../../../src/workers/backgroundWorker';

describe('startBackgroundWorker', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('keeps running the next processors when one of them fails', async () => {
    vi.useFakeTimers();
    const errorSpy = vi.spyOn(logger, 'error').mockImplementation(() => undefined);
    const failing = vi.fn().mockRejectedValue(new Error('database unavailable'));
    const next = vi.fn().mockResolvedValue(undefined);

    const stop = startBackgroundWorker([failing, next], 1000);
    await vi.advanceTimersByTimeAsync(1000);
    stop();

    expect(failing).toHaveBeenCalledTimes(1);
    expect(next).toHaveBeenCalledTimes(1);
    expect(errorSpy).toHaveBeenCalledTimes(1);
  });
});
