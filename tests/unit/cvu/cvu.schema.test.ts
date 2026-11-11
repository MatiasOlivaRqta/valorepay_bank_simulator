import { describe, expect, it } from 'vitest';
import { createCvuSchema } from '../../../src/modules/cvu/cvu.schema';

const validBody = {
  ownerName: 'Ana Gomez',
  cuit: '20123456786',
  personType: 'F',
  pspCode: '1234',
};

describe('createCvuSchema', () => {
  it('accepts a CUIT with a valid check digit', () => {
    expect(createCvuSchema.safeParse(validBody).success).toBe(true);
  });

  it('rejects a CUIT with an invalid check digit', () => {
    const result = createCvuSchema.safeParse({ ...validBody, cuit: '20123456787' });

    expect(result.success).toBe(false);
  });
});
