import path from 'node:path';
import { SecurityError } from './errors.js';

/**
 * Resolve `requested` against `projectRoot` and ensure the result stays inside it.
 * Used by every tool that accepts a file path argument (save_blend_file,
 * import_model, etc.). When `projectRoot` is null, containment is disabled
 * and the path is returned as-is (after normalization) — that mode is intended
 * only for development; production deployments must set BLENDER_PROJECT_ROOT.
 *
 * @param {string} requested
 * @param {string | null} projectRoot
 * @returns {string} absolute, contained path
 */
export const resolveSafePath = (requested, projectRoot) => {
  if (!requested || typeof requested !== 'string') {
    throw new SecurityError('Path must be a non-empty string');
  }
  const normalized = path.normalize(requested);

  if (!projectRoot) {
    return path.resolve(normalized);
  }

  const absoluteRoot = path.resolve(projectRoot);
  const absoluteRequested = path.isAbsolute(normalized)
    ? path.resolve(normalized)
    : path.resolve(absoluteRoot, normalized);

  const rel = path.relative(absoluteRoot, absoluteRequested);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new SecurityError('Path escapes project root', {
      requested,
      projectRoot: absoluteRoot,
    });
  }
  return absoluteRequested;
};
