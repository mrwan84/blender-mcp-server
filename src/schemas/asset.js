import { z } from 'zod';

export const ListAssetsInput = z.object({
  library: z.string().optional().describe('Asset library name; default = ALL'),
  type: z
    .enum(['OBJECT', 'MATERIAL', 'WORLD', 'COLLECTION', 'NODE_TREE', 'POSE', 'BRUSH', 'ALL'])
    .default('ALL'),
});

export const ImportAssetInput = z.object({
  library: z.string().min(1),
  asset: z.string().min(1),
  type: z.enum(['OBJECT', 'MATERIAL', 'WORLD', 'COLLECTION', 'NODE_TREE', 'POSE', 'BRUSH']),
  link: z.boolean().default(false).describe('Link instead of append'),
});

export const SearchAssetsInput = z.object({
  query: z.string().min(1),
  library: z.string().optional(),
  limit: z.number().int().positive().max(500).default(50),
});
