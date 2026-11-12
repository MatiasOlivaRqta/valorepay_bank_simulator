import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { logger } from '../../../src/config/logger';
import { WebhookService } from '../../../src/modules/webhook/webhook.service';
import type { WebhookRepositoryInterface } from '../../../src/modules/webhook/webhook.types';
import { FakeWebhookServer } from '../../support/webhookServer';

const webhookServer = new FakeWebhookServer();

function repositoryFailingOnMarkDelivered(): WebhookRepositoryInterface {
  return {
    findDue: vi.fn().mockResolvedValue([
      { id: '6f1c2a52-0f7a-4c55-9b1e-3d3b8f3f2a10', bank: 'B', payload: { hello: 'world' }, attempts: 0 },
    ]),
    markDelivered: vi.fn().mockRejectedValue(new Error('database unavailable')),
    reschedule: vi.fn().mockResolvedValue(undefined),
    markFailed: vi.fn().mockResolvedValue(undefined),
  };
}

describe('webhook delivery with a storage error', () => {
  beforeAll(() => webhookServer.start());
  afterAll(() => webhookServer.stop());
  afterEach(() => {
    webhookServer.reset();
    vi.restoreAllMocks();
  });

  it('does not treat a delivered webhook as failed when marking it delivered fails', async () => {
    const repository = repositoryFailingOnMarkDelivered();
    const warnSpy = vi.spyOn(logger, 'warn');

    await expect(new WebhookService(repository).processDue()).rejects.toThrow('database unavailable');

    expect(webhookServer.received).toHaveLength(1);
    expect(repository.reschedule).not.toHaveBeenCalled();
    expect(repository.markFailed).not.toHaveBeenCalled();
    expect(warnSpy).not.toHaveBeenCalledWith(expect.anything(), 'Webhook delivery failed');
  });
});
