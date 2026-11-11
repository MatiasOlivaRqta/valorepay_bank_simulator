import type { Request, Response } from 'express';
import { successResponse } from '../../http/successResponse.js';
import { assignAliasSchema, createCvuSchema } from './cvu.schema.js';
import type { CvuService } from './cvu.service.js';

export class CvuController {
  constructor(private readonly service: CvuService) {}

  async assignAlias(request: Request<{ cvu: string }>, response: Response): Promise<void> {
    const { alias } = assignAliasSchema.parse(request.body);
    const data = await this.service.assignAlias(response.locals.bank, request.params.cvu, alias);
    response.status(200).json(successResponse('Alias assigned', data));
  }

  async create(request: Request, response: Response): Promise<void> {
    const input = createCvuSchema.parse(request.body);
    const { id, cvu, ownerName, cuit, personType, pspCode, createdAt } = await this.service.create(response.locals.bank, input);
    response.status(201).json(successResponse('CVU created', {
      id, cvu, ownerName, cuit, personType, pspCode, createdAt,
    }));
  }
}
