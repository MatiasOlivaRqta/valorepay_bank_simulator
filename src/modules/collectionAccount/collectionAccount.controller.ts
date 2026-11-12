import type { Request, Response } from 'express';
import type { CollectionAccountService } from './collectionAccount.service.js';

export class CollectionAccountController {
  constructor(private readonly service: CollectionAccountService) {}

  async find(_request: Request, response: Response): Promise<void> {
    const result = await this.service.findByBank(response.locals.bank);
    response.status(200).json(result);
  }
}
