import type { Request, Response } from 'express';
import {
  idempotencyKeyParamSchema, idempotencyKeySchema, receiveTransferSchema,
  sendTransferSchema, transferIdParamSchema,
} from './transfer.schema.js';
import type { TransferService } from './transfer.service.js';

export class TransferController {
  constructor(private readonly service: TransferService) {}

  async findById(request: Request, response: Response): Promise<void> {
    const { id } = transferIdParamSchema.parse(request.params);
    const result = await this.service.findById(response.locals.bank, id);
    response.status(200).json(result);
  }

  async findByIdempotencyKey(request: Request, response: Response): Promise<void> {
    const { key } = idempotencyKeyParamSchema.parse(request.params);
    const result = await this.service.findByIdempotencyKey(response.locals.bank, key);
    response.status(200).json(result);
  }

  async send(request: Request, response: Response): Promise<void> {
    const { 'Idempotency-Key': key } = idempotencyKeySchema.parse({
      'Idempotency-Key': request.get('Idempotency-Key'),
    });
    const body = sendTransferSchema.parse(request.body);
    const result = await this.service.send(response.locals.bank, key, body);
    response.status(result.status).json(result.body);
  }

  async receive(request: Request, response: Response): Promise<void> {
    const { 'Idempotency-Key': key } = idempotencyKeySchema.parse({
      'Idempotency-Key': request.get('Idempotency-Key'),
    });
    const body = receiveTransferSchema.parse(request.body);
    const result = await this.service.receive(response.locals.bank, key, body);
    response.status(result.status).json(result.body);
  }
}
