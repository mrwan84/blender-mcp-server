import { z } from 'zod';
import { Vector3Schema } from './common.js';

export const ModeEnum = z.enum([
  'OBJECT',
  'EDIT',
  'SCULPT',
  'POSE',
  'WEIGHT_PAINT',
  'TEXTURE_PAINT',
  'VERTEX_PAINT',
]);

export const SwitchModeInput = z.object({
  object: z.string().min(1),
  mode: ModeEnum,
});

export const BrushStrokeInput = z.object({
  object: z.string().min(1),
  brush: z.string().default('SculptDraw'),
  strength: z.number().min(0).max(2).default(0.5),
  size: z.number().int().positive().default(50),
  points: z
    .array(
      z.object({
        location: Vector3Schema,
        pressure: z.number().min(0).max(1).default(1),
        time: z.number().nonnegative().default(0),
      }),
    )
    .min(2)
    .describe('Synthetic stroke points (at least two)'),
});
