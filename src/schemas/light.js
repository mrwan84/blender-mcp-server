import { z } from 'zod';
import { Vector3Schema, RGBSchema } from './common.js';

export const LightTypeEnum = z.enum(['POINT', 'SUN', 'SPOT', 'AREA']);

export const CreateLightInput = z.object({
  name: z.string().min(1).optional(),
  type: LightTypeEnum,
  location: Vector3Schema.default([0, 0, 3]),
  color: RGBSchema.default([1, 1, 1]),
  energy: z.number().nonnegative().default(1000),
  shadow: z.boolean().default(true),
  radius: z.number().nonnegative().optional(),
  spot_size: z.number().positive().optional().describe('SPOT only: cone angle (rad)'),
  spot_blend: z.number().min(0).max(1).optional(),
  area_size: z.number().positive().optional().describe('AREA only: square edge or x size'),
  area_size_y: z.number().positive().optional(),
  collection: z.string().optional(),
});

export const ModifyLightInput = z.object({
  name: z.string().min(1),
  energy: z.number().nonnegative().optional(),
  color: RGBSchema.optional(),
  shadow: z.boolean().optional(),
  radius: z.number().nonnegative().optional(),
  spot_size: z.number().positive().optional(),
  spot_blend: z.number().min(0).max(1).optional(),
  area_size: z.number().positive().optional(),
  area_size_y: z.number().positive().optional(),
});

export const DeleteLightInput = z.object({ name: z.string().min(1) });
