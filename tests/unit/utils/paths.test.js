import { describe, it, expect } from 'vitest';
import path from 'node:path';
import { resolveSafePath } from '../../../src/utils/paths.js';
import { SecurityError } from '../../../src/utils/errors.js';

const ROOT = path.resolve('/tmp/blender-mcp-test');

describe('resolveSafePath', () => {
  it('returns absolute path when no root configured', () => {
    const out = resolveSafePath('foo/bar.blend', null);
    expect(path.isAbsolute(out)).toBe(true);
  });

  it('contains relative path under root', () => {
    const out = resolveSafePath('models/cube.blend', ROOT);
    expect(out.startsWith(path.resolve(ROOT))).toBe(true);
  });

  it('rejects upward traversal', () => {
    expect(() => resolveSafePath('../escape.blend', ROOT)).toThrow(SecurityError);
    expect(() => resolveSafePath('../../etc/passwd', ROOT)).toThrow(SecurityError);
  });

  it('rejects absolute paths outside root', () => {
    expect(() => resolveSafePath('/etc/passwd', ROOT)).toThrow(SecurityError);
  });

  it('accepts absolute paths inside root', () => {
    const inside = path.join(ROOT, 'inside.blend');
    expect(resolveSafePath(inside, ROOT)).toBe(inside);
  });

  it('rejects non-string input', () => {
    expect(() => resolveSafePath('', ROOT)).toThrow(SecurityError);
    expect(() => resolveSafePath(null, ROOT)).toThrow(SecurityError);
  });
});
