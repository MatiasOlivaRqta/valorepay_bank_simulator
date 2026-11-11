import type { Request, Response } from 'express';
import { idempotencyKeySchema, sendTransferSchema } from './transfer.schema.js';
import type { TransferService } from './transfer.service.js';

export class TransferController {
  constructor(private readonly service: TransferService) {}

  async send(request: Request, response: Response): Promise<void> {
    const { 'Idempotency-Key': key } = idempotencyKeySchema.parse({
      'Idempotency-Key': request.get('Idempotency-Key'),
    });
    const body = sendTransferSchema.parse(request.body);
    const result = await this.service.send(response.locals.bank, key, body);
    response.status(result.status).json(result.body);
  }
}
