import { ValidationError } from '../utils/errors.js';

/**
 * Run a Zod schema against arbitrary input and throw a ValidationError on
 * failure. Returns the parsed (and type-narrowed) value on success.
 *
 * @template T
 * @param {{ safeParse: (v: unknown) => { success: boolean, data?: T, error?: import('zod').ZodError } }} schema
 * @param {unknown} value
 * @param {string} [where]    descriptive context for the error message
 * @returns {T}
 */
export const validate = (schema, value, where = 'input') => {
  const result = schema.safeParse(value);
  if (!result.success) {
    const issues = result.error.issues.map((i) => ({
      path: i.path.join('.'),
      message: i.message,
      code: i.code,
    }));
    throw new ValidationError(`Invalid ${where}`, { issues });
  }
  return result.data;
};
