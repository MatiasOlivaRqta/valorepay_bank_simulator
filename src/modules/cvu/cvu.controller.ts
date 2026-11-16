import type { Request, Response } from 'express';
import { successResponse } from '../../http/successResponse.js';
import { aliasParamSchema, assignAliasSchema, createCvuSchema, cvuParamSchema, listCvusQuerySchema } from './cvu.schema.js';
import type { CvuService } from './cvu.service.js';

export class CvuController {
  constructor(private readonly service: CvuService) {}

  async listByCuit(request: Request, response: Response): Promise<void> {
    const { cuit } = listCvusQuerySchema.parse(request.query);
    const data = await this.service.listByCuit(response.locals.bank, cuit);
    response.status(200).json(successResponse('CVUs found', data));
  }

  async lookupByCvu(request: Request<{ cvu: string }>, response: Response): Promise<void> {
    const { cvu } = cvuParamSchema.parse(request.params);
    const data = await this.service.lookupByCvu(cvu);
    response.status(200).json(successResponse('Account found', data));
  }

  async lookupByAlias(request: Request<{ alias: string }>, response: Response): Promise<void> {
    const { alias } = aliasParamSchema.parse(request.params);
    const data = await this.service.lookupByAlias(alias);
    response.status(200).json(successResponse('Account found', data));
  }

  async assignAlias(request: Request<{ cvu: string }>, response: Response): Promise<void> {
    const { alias } = assignAliasSchema.parse(request.body);
    const data = await this.service.assignAlias(response.locals.bank, request.params.cvu, alias);
    response.status(200).json(successResponse('Alias assigned', data));
  }

  async close(request: Request<{ cvu: string }>, response: Response): Promise<void> {
    const { cvu } = cvuParamSchema.parse(request.params);
    const data = await this.service.close(response.locals.bank, cvu);
    response.status(200).json(successResponse('CVU closed', data));
  }

  async create(request: Request, response: Response): Promise<void> {
    const input = createCvuSchema.parse(request.body);
    const { id, cvu, ownerName, cuit, personType, pspCode, createdAt } = await this.service.create(response.locals.bank, input);
    response.status(201).json(successResponse('CVU created', {
      id, cvu, ownerName, cuit, personType, pspCode, createdAt,
    }));
  }
}
