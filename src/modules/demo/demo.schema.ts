import { z } from 'zod';
import { BankMode } from './demo.types.js';

export const setModeSchema = z.object({
  mode: z.enum(BankMode),
});
