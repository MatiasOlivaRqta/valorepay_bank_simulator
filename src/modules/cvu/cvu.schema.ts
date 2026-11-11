import { z } from 'zod';
import { cuitSchema } from '../../schemas/cuit.schema.js';
import { PersonType } from './cvu.types.js';

export const createCvuSchema = z.object({
  ownerName: z.string().trim().min(1).max(100),
  cuit: cuitSchema,
  personType: z.enum(PersonType),
  pspCode: z.string().regex(/^\d{4}$/),
});

export const assignAliasSchema = z.object({
  alias: z.string().min(6).max(20).regex(/^[A-Za-z0-9.-]+$/).transform((alias) => alias.toLowerCase()),
});
