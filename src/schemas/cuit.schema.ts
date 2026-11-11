import { z } from 'zod';

const CUIT_WEIGHTS = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];

function hasValidCuitCheckDigit(cuit: string): boolean {
  if (!/^\d{11}$/.test(cuit)) return false;

  const sum = CUIT_WEIGHTS.reduce((total, weight, index) => total + Number(cuit[index]) * weight, 0);
  const remainder = 11 - (sum % 11);
  const digit = remainder === 11 ? 0 : remainder;
  return digit !== 10 && digit === Number(cuit[10]);
}

export const cuitSchema = z.string().regex(/^\d{11}$/).refine(hasValidCuitCheckDigit, 'Invalid CUIT check digit');
