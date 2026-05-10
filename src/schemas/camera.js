import { z } from 'zod';
import { Vector3Schema, EulerSchema, TransformSchema } from './common.js';

export const CreateCameraInput = z.object({
  name: z.string().min(1).optional(),
  location: Vector3Schema.default([0, -5, 1.6]),
  rotation_euler: EulerSchema.default([Math.PI / 2, 0, 0]),
  type: z.enum(['PERSP', 'ORTHO', 'PANO']).default('PERSP'),
  lens: z.number().positive().optional(),
  ortho_scale: z.number().positive().optional(),
  collection: z.string().optional(),
});

export const SetActiveCameraInput = z.object({ name: z.string().min(1) });

export const MoveCameraInput = z.object({
  name: z.string().min(1),
  transform: TransformSchema,
});

export const FrameSelectedInput = z.object({
  camera: z.string().optional().describe('Camera to frame from; default = active camera'),
  margin: z.number().min(0).max(2).default(0.1),
});

export const SetCameraPropertiesInput = z.object({
  name: z.string().min(1),
  lens: z.number().positive().optional(),
  sensor_width: z.number().positive().optional(),
  sensor_height: z.number().positive().optional(),
  clip_start: z.number().positive().optional(),
  clip_end: z.number().positive().optional(),
  dof: z
    .object({
      use_dof: z.boolean().optional(),
      focus_distance: z.number().positive().optional(),
      aperture_fstop: z.number().positive().optional(),
      focus_object: z.string().optional(),
    })
    .optional(),
});
