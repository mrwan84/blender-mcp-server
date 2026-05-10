import { describe, it, expect } from 'vitest';
import {
  DEFAULT_OPERATOR_ALLOWLIST,
  effectiveOperatorAllowlist,
  assertOperatorAllowed,
} from '../../../src/middleware/security.js';
import { SecurityError } from '../../../src/utils/errors.js';

describe('operator allowlist', () => {
  it('default includes mesh and object primitives', () => {
    expect(DEFAULT_OPERATOR_ALLOWLIST).toContain('mesh.primitive_cube_add');
    expect(DEFAULT_OPERATOR_ALLOWLIST).toContain('object.delete');
  });

  it('falls back to default when user list is empty', () => {
    expect(effectiveOperatorAllowlist([])).toBe(DEFAULT_OPERATOR_ALLOWLIST);
  });

  it('uses user override when non-empty', () => {
    const ovr = ['object.delete'];
    expect(effectiveOperatorAllowlist(ovr)).toBe(ovr);
  });

  it('allows exact matches', () => {
    expect(() => assertOperatorAllowed('object.delete', ['object.delete'])).not.toThrow();
  });

  it('supports wildcard prefixes', () => {
    expect(() => assertOperatorAllowed('object.modifier_apply', ['object.*'])).not.toThrow();
  });

  it('rejects operators not on the list', () => {
    expect(() => assertOperatorAllowed('script.run', ['object.delete'])).toThrow(SecurityError);
    expect(() => assertOperatorAllowed('', ['object.delete'])).toThrow(SecurityError);
  });
});
