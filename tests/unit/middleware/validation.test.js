import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import { validate } from '../../../src/middleware/validation.js';
import { ValidationError } from '../../../src/utils/errors.js';

const schema = z.object({
  name: z.string().min(1),
  count: z.number().int().nonnegative(),
});

describe('validate', () => {
  it('returns parsed value on success', () => {
    expect(validate(schema, { name: 'x', count: 3 })).toEqual({ name: 'x', count: 3 });
  });

  it('throws ValidationError with structured issues', () => {
    try {
      validate(schema, { name: '', count: -1 }, 'tool args');
      expect.fail('should have thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(ValidationError);
      expect(err.message).toBe('Invalid tool args');
      expect(Array.isArray(err.data.issues)).toBe(true);
      const paths = err.data.issues.map((i) => i.path);
      expect(paths).toContain('name');
      expect(paths).toContain('count');
    }
  });
});
