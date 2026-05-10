import { z } from 'zod';

/** 3D vector — used for positions, scales, dimensions. */
export const Vector3Schema = z.tuple([z.number(), z.number(), z.number()]);

/** Euler rotation in radians (default Blender 'XYZ' order). */
export const EulerSchema = z.tuple([z.number(), z.number(), z.number()]);

/** Quaternion (w, x, y, z). */
export const QuaternionSchema = z.tuple([z.number(), z.number(), z.number(), z.number()]);

/** RGBA in 0..1. */
export const RGBASchema = z.tuple([
  z.number().min(0).max(1),
  z.number().min(0).max(1),
  z.number().min(0).max(1),
  z.number().min(0).max(1),
]);

/** RGB (alpha defaults to 1 elsewhere). */
export const RGBSchema = z.tuple([
  z.number().min(0).max(1),
  z.number().min(0).max(1),
  z.number().min(0).max(1),
]);

export const TransformSchema = z.object({
  location: Vector3Schema.optional(),
  rotation_euler: EulerSchema.optional(),
  scale: Vector3Schema.optional(),
});

/** Reference to an object by name (Blender's primary key). */
export const ObjectRefSchema = z.object({
  name: z.string().min(1),
});

/** Standard "operation succeeded" envelope. */
export const SuccessSchema = z.object({
  success: z.literal(true),
});

/** Generic "{ name } changed" response shape. */
export const NameResponseSchema = z.object({
  name: z.string(),
});

/** Bounding box. */
export const BoundsSchema = z.object({
  min: Vector3Schema,
  max: Vector3Schema,
});

/** Object visibility flags. */
export const VisibilitySchema = z.object({
  hide_viewport: z.boolean().optional(),
  hide_render: z.boolean().optional(),
  hide_select: z.boolean().optional(),
});
