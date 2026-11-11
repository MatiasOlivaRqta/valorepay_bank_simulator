import { z } from 'zod';
import { PersonType } from './cvu.types.js';

const CUIT_WEIGHTS = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];

function hasValidCuitCheckDigit(cuit: string): boolean {
  if (!/^\d{11}$/.test(cuit)) return false;

  const sum = CUIT_WEIGHTS.reduce((total, weight, index) => total + Number(cuit[index]) * weight, 0);
  const remainder = 11 - (sum % 11);
  const digit = remainder === 11 ? 0 : remainder;
  return digit !== 10 && digit === Number(cuit[10]);
}

export const createCvuSchema = z.object({
  ownerName: z.string().trim().min(1).max(100),
  cuit: z.string().regex(/^\d{11}$/).refine(hasValidCuitCheckDigit, 'Invalid CUIT check digit'),
  personType: z.enum(PersonType),
  pspCode: z.string().regex(/^\d{4}$/),
});

export const assignAliasSchema = z.object({
  alias: z.string().min(6).max(20).regex(/^[A-Za-z0-9.-]+$/).transform((alias) => alias.toLowerCase()),
});
