import { z } from 'zod';

export const ListCollectionsInput = z.object({
  scene: z.string().optional(),
});

export const CreateCollectionInput = z.object({
  name: z.string().min(1),
  parent: z.string().optional().describe('Parent collection; defaults to scene root'),
});

export const DeleteCollectionInput = z.object({
  name: z.string().min(1),
  hierarchy: z.boolean().default(false).describe('Also delete child collections + objects'),
});

export const MoveObjectToCollectionInput = z.object({
  object: z.string().min(1),
  collection: z.string().min(1),
  unlink_from_others: z.boolean().default(true),
});
