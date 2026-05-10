import { z } from 'zod';

export const GetSceneInfoInput = z.object({
  name: z.string().optional().describe('Scene name; omit for active scene'),
});

export const NewSceneInput = z.object({
  name: z.string().min(1),
  type: z
    .enum(['NEW', 'EMPTY', 'LINK_COPY', 'FULL_COPY'])
    .default('NEW')
    .describe('Blender scene_new operator type'),
});

export const SwitchSceneInput = z.object({ name: z.string().min(1) });

export const DeleteSceneInput = z.object({ name: z.string().min(1) });

export const SaveBlendFileInput = z.object({
  filepath: z.string().min(1).describe('Absolute or project-relative .blend path'),
  overwrite: z.boolean().default(false),
  compress: z.boolean().default(false),
});

export const OpenBlendFileInput = z.object({
  filepath: z.string().min(1),
  load_ui: z.boolean().default(true),
});

export const NewBlendFileInput = z.object({
  use_factory_settings: z.boolean().default(false),
});
