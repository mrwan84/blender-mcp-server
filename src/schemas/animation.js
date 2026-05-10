import { z } from 'zod';

export const ListAnimationsInput = z.object({
  include_actions: z.boolean().default(true),
  include_nla: z.boolean().default(true),
  include_keyframes: z.boolean().default(false),
  object: z.string().optional().describe('If set, only show animation data for this object'),
});

export const SetKeyframeInput = z.object({
  object: z.string().min(1),
  data_path: z
    .string()
    .min(1)
    .describe('Blender data path (e.g. "location", "rotation_euler", "scale")'),
  frame: z.number().int(),
  value: z.unknown().optional().describe('Value to set before keying; omit to key current value'),
  index: z.number().int().nonnegative().optional(),
  interpolation: z.enum(['CONSTANT', 'LINEAR', 'BEZIER']).optional(),
});

export const DeleteKeyframeInput = z.object({
  object: z.string().min(1),
  data_path: z.string().min(1),
  frame: z.number().int(),
  index: z.number().int().nonnegative().optional(),
});

export const PlayAnimationInput = z.object({
  reverse: z.boolean().default(false),
});

export const PauseAnimationInput = z.object({});
export const StopAnimationInput = z.object({});

export const SetTimelineInput = z.object({
  frame_start: z.number().int().optional(),
  frame_end: z.number().int().optional(),
  current_frame: z.number().int().optional(),
  fps: z.number().int().positive().optional(),
});
