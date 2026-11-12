import { prisma } from '../../config/database.js';
import type { WebhookEventData, WebhookRepositoryInterface } from './webhook.types.js';

export class WebhookRepository implements WebhookRepositoryInterface {
  async findDue(now: Date): Promise<WebhookEventData[]> {
    return prisma.webhookEvent.findMany({
      where: { status: 'PENDING', nextAttemptAt: { lte: now } },
      orderBy: { createdAt: 'asc' },
      take: 50,
    });
  }

  async markDelivered(id: string, attempts: number): Promise<void> {
    await prisma.webhookEvent.update({ where: { id }, data: { status: 'DELIVERED', attempts } });
  }

  async reschedule(id: string, attempts: number, nextAttemptAt: Date): Promise<void> {
    await prisma.webhookEvent.update({ where: { id }, data: { status: 'PENDING', attempts, nextAttemptAt } });
  }

  async markFailed(id: string, attempts: number): Promise<void> {
    await prisma.webhookEvent.update({ where: { id }, data: { status: 'FAILED', attempts } });
  }
}
