import type { Request, Response } from 'express';
import { successResponse } from '../../http/successResponse.js';
import { setModeSchema } from './demo.schema.js';
import type { DemoService } from './demo.service.js';

export class DemoController {
  constructor(private readonly service: DemoService) {}

  setMode(request: Request, response: Response): void {
    const { mode } = setModeSchema.parse(request.body);
    const bank = response.locals.bank;
    this.service.setMode(bank, mode);
    response.status(200).json(successResponse('Bank mode updated', { bank, mode }));
  }
}
