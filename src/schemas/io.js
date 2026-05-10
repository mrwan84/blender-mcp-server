import { z } from 'zod';

export const ImportFormatEnum = z.enum(['FBX', 'OBJ', 'GLTF', 'USD', 'ALEMBIC', 'STL']);
export const ExportFormatEnum = z.enum(['FBX', 'OBJ', 'GLTF', 'USD', 'STL']);

export const ImportModelInput = z.object({
  filepath: z.string().min(1),
  format: ImportFormatEnum,
  scale: z.number().positive().default(1.0),
  forward_axis: z.enum(['X', 'Y', 'Z', '-X', '-Y', '-Z']).optional(),
  up_axis: z.enum(['X', 'Y', 'Z', '-X', '-Y', '-Z']).optional(),
  collection: z.string().optional(),
});

export const ExportModelInput = z.object({
  filepath: z.string().min(1),
  format: ExportFormatEnum,
  use_selection: z.boolean().default(false),
  apply_modifiers: z.boolean().default(true),
  forward_axis: z.enum(['X', 'Y', 'Z', '-X', '-Y', '-Z']).optional(),
  up_axis: z.enum(['X', 'Y', 'Z', '-X', '-Y', '-Z']).optional(),
});
