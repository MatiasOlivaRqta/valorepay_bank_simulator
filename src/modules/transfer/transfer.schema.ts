import { z } from 'zod';
import { cuitSchema } from '../../schemas/cuit.schema.js';
import { TransferConcept } from './transfer.types.js';

export const sendTransferSchema = z.object({
  originCvu: z.string().regex(/^\d{22}$/),
  destinationCvu: z.string().regex(/^\d{22}$/),
  destinationCuit: cuitSchema,
  amount: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  concept: z.enum(TransferConcept).default(TransferConcept.VAR),
  description: z.string().max(100).optional(),
});

export const idempotencyKeySchema = z.object({
  'Idempotency-Key': z.string().min(1).max(100),
});

export const transferIdParamSchema = z.object({
  id: z.uuid(),
});

export const idempotencyKeyParamSchema = z.object({
  key: z.string().min(1).max(100),
});
