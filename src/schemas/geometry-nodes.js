import { z } from 'zod';
import { NodeRefSchema, NodeLinkSchema } from './material.js';

export const CreateGeometryNodesSetupInput = z.object({
  object: z.string().min(1).describe('Object that will receive the GN modifier'),
  modifier_name: z.string().min(1).default('GeometryNodes'),
  tree_name: z.string().min(1).optional(),
  starter: z
    .enum(['EMPTY', 'GROUP_INPUT_OUTPUT', 'POINT_DISTRIBUTE'])
    .default('GROUP_INPUT_OUTPUT')
    .describe('Initial node configuration'),
});

export const ModifyGeometryNodesInput = z.object({
  tree: z.string().min(1).describe('Geometry node-tree name'),
  add_nodes: z.array(NodeRefSchema).default([]),
  add_links: z.array(NodeLinkSchema).default([]),
  remove_nodes: z.array(z.string()).default([]),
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

export const EvaluateGeometryNodesInput = z.object({
  object: z.string().min(1),
});
