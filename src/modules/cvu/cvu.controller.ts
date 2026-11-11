import type { Request, Response } from 'express';
import { successResponse } from '../../http/successResponse.js';
import { createCvuSchema } from './cvu.schema.js';
import type { CvuService } from './cvu.service.js';
import { Bank } from './cvu.types.js';

export class CvuController {
  constructor(private readonly service: CvuService) {}

  async create(request: Request, response: Response): Promise<void> {
    const input = createCvuSchema.parse(request.body);
    const { id, cvu, ownerName, cuit, personType, pspCode, createdAt } = await this.service.create(Bank.A, input);
    response.status(201).json(successResponse('CVU created', {
      id, cvu, ownerName, cuit, personType, pspCode, createdAt,
    }));
  }
}
