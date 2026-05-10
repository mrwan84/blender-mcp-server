import { z } from 'zod';
import {
  Vector3Schema,
  EulerSchema,
  TransformSchema,
  VisibilitySchema,
} from './common.js';

export const ObjectTypeEnum = z.enum([
  'cube',
  'uv_sphere',
  'ico_sphere',
  'plane',
  'cylinder',
  'cone',
  'torus',
  'monkey',
  'curve_bezier',
  'curve_nurbs',
  'text',
  'empty',
]);

export const ListObjectsInput = z.object({
  scene: z.string().optional(),
  type_filter: z
    .enum(['MESH', 'CURVE', 'CAMERA', 'LIGHT', 'EMPTY', 'FONT', 'ARMATURE', 'ALL'])
    .default('ALL'),
});

export const GetObjectInfoInput = z.object({
  name: z.string().min(1),
  include_geometry_stats: z.boolean().default(true),
  include_modifiers: z.boolean().default(true),
  include_materials: z.boolean().default(true),
  include_animation: z.boolean().default(false),
  include_constraints: z.boolean().default(false),
});

export const CreateObjectInput = z.object({
  type: ObjectTypeEnum,
  name: z.string().min(1).optional(),
  location: Vector3Schema.default([0, 0, 0]),
  rotation_euler: EulerSchema.default([0, 0, 0]),
  scale: Vector3Schema.default([1, 1, 1]),
  size: z.number().positive().optional().describe('Primary dimension hint (radius/size)'),
  segments: z.number().int().min(3).max(512).optional(),
  rings: z.number().int().min(3).max(512).optional(),
  text_body: z.string().optional().describe('Body text when type=text'),
  collection: z.string().optional(),
});

export const ModifyObjectInput = z.object({
  name: z.string().min(1),
  rename: z.string().min(1).optional(),
  transform: TransformSchema.optional(),
  visibility: VisibilitySchema.optional(),
  parent: z.string().nullable().optional().describe('null clears parent'),
  add_constraint: z
    .object({
      type: z.string(),
      name: z.string().optional(),
      target: z.string().optional(),
      influence: z.number().min(0).max(1).default(1),
    })
    .optional(),
  remove_constraint: z.string().optional(),
});

export const DuplicateObjectInput = z.object({
  name: z.string().min(1),
  linked: z.boolean().default(false),
  new_name: z.string().optional(),
  offset: Vector3Schema.default([0, 0, 0]),
});

export const DeleteObjectInput = z.object({
  name: z.string().min(1),
  delete_children: z.boolean().default(false),
});

export const SelectObjectsInput = z.object({
  names: z.array(z.string().min(1)),
  mode: z.enum(['set', 'add', 'remove']).default('set'),
  active: z.string().optional(),
});

export const ParentObjectsInput = z.object({
  child: z.string().min(1),
  parent: z.string().min(1).nullable(),
  type: z.enum(['OBJECT', 'BONE', 'VERTEX']).default('OBJECT'),
  keep_transform: z.boolean().default(true),
});

export const JoinObjectsInput = z.object({
  active: z.string().min(1).describe('The object that survives — others merge into it'),
  others: z.array(z.string().min(1)).min(1),
});

export const SeparateObjectInput = z.object({
  name: z.string().min(1),
  by: z.enum(['LOOSE', 'MATERIAL', 'SELECTED']),
});
