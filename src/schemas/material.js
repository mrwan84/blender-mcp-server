import { z } from 'zod';
import { RGBASchema, RGBSchema } from './common.js';

export const ListMaterialsInput = z.object({
  used_only: z.boolean().default(false).describe('Only list materials referenced by an object'),
});

export const CreateMaterialInput = z.object({
  name: z.string().min(1),
  base_color: RGBASchema.default([0.8, 0.8, 0.8, 1.0]),
  metallic: z.number().min(0).max(1).default(0),
  roughness: z.number().min(0).max(1).default(0.5),
  ior: z.number().positive().default(1.45),
  use_nodes: z.boolean().default(true),
  emission_color: RGBSchema.optional(),
  emission_strength: z.number().min(0).optional(),
});

export const DeleteMaterialInput = z.object({
  name: z.string().min(1),
  unlink_from_objects: z.boolean().default(true),
});

export const ApplyMaterialInput = z.object({
  object: z.string().min(1),
  material: z.string().min(1),
  slot: z.number().int().nonnegative().optional().describe('Slot index; omit to append'),
  make_active: z.boolean().default(true),
});

export const NodeRefSchema = z.object({
  name: z.string().min(1),
  type: z.string().min(1),
  location: z.tuple([z.number(), z.number()]).optional(),
  inputs: z.record(z.unknown()).optional(),
  properties: z.record(z.unknown()).optional(),
});

export const NodeLinkSchema = z.object({
  from_node: z.string().min(1),
  from_socket: z.union([z.string(), z.number().int()]),
  to_node: z.string().min(1),
  to_socket: z.union([z.string(), z.number().int()]),
});

export const EditMaterialNodesInput = z.object({
  material: z.string().min(1),
  add_nodes: z.array(NodeRefSchema).default([]),
  add_links: z.array(NodeLinkSchema).default([]),
  remove_nodes: z.array(z.string()).default([]),
  remove_links: z
    .array(NodeLinkSchema.partial({ from_socket: true, to_socket: true }))
    .default([]),
  set_inputs: z
    .array(
      z.object({
        node: z.string(),
        input: z.union([z.string(), z.number().int()]),
        value: z.unknown(),
      }),
    )
    .default([]),
});

export const ListTexturesInput = z.object({});

export const AssignTextureInput = z.object({
  material: z.string().min(1),
  image_path: z.string().min(1),
  socket: z.string().default('Base Color'),
  colorspace: z.string().optional(),
});
