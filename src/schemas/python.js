import { z } from 'zod';

export const RunPythonInput = z.object({
  code: z.string().min(1).max(50_000),
  args: z.record(z.unknown()).default({}),
  timeout_ms: z.number().int().positive().max(120_000).optional(),
  return_stdout: z.boolean().default(true),
});

export const ExecuteOperatorInput = z.object({
  operator: z.string().min(1).describe('e.g. "mesh.primitive_cube_add"'),
  args: z.record(z.unknown()).default({}),
  override_context: z.record(z.unknown()).optional(),
});

export const UndoInput = z.object({
  steps: z.number().int().positive().max(100).default(1),
});
export const RedoInput = z.object({
  steps: z.number().int().positive().max(100).default(1),
});
export const GetConsoleLogsInput = z.object({
  limit: z.number().int().positive().max(10_000).default(500),
  level: z.enum(['DEBUG', 'INFO', 'WARNING', 'ERROR']).optional(),
});
export const SearchBlenderDocsInput = z.object({
  query: z.string().min(1),
  limit: z.number().int().positive().max(50).default(10),
});
