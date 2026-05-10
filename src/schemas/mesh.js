import { z } from 'zod';

export const EditMeshOpEnum = z.enum([
  'extrude',
  'inset',
  'bevel',
  'subdivide',
  'merge',
  'dissolve',
  'triangulate',
  'decimate',
]);

export const EditMeshInput = z.object({
  name: z.string().min(1),
  operation: EditMeshOpEnum,
  selection: z
    .object({
      mode: z.enum(['VERT', 'EDGE', 'FACE']).default('FACE'),
      indices: z.array(z.number().int().nonnegative()).optional(),
      all: z.boolean().default(false),
    })
    .default({ mode: 'FACE', all: false }),
  params: z
    .object({
      offset: z.number().optional(),
      thickness: z.number().optional(),
      width: z.number().optional(),
      segments: z.number().int().min(1).max(64).optional(),
      cuts: z.number().int().min(1).max(64).optional(),
      ratio: z.number().min(0).max(1).optional(),
      type: z.enum(['CENTER', 'FIRST', 'LAST']).optional(),
    })
    .default({}),
});

export const ModifierTypeEnum = z.enum([
  'SUBSURF',
  'BOOLEAN',
  'MIRROR',
  'ARRAY',
  'BEVEL',
  'SOLIDIFY',
  'REMESH',
  'SHRINKWRAP',
  'NODES',
]);

export const AddModifierInput = z.object({
  object: z.string().min(1),
  type: ModifierTypeEnum,
  name: z.string().optional(),
  settings: z.record(z.unknown()).default({}),
});

export const ApplyModifierInput = z.object({
  object: z.string().min(1),
  name: z.string().min(1),
});

export const RemoveModifierInput = z.object({
  object: z.string().min(1),
  name: z.string().min(1),
});
