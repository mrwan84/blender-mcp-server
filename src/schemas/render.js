import { z } from 'zod';

export const RenderEngineEnum = z.enum(['CYCLES', 'BLENDER_EEVEE_NEXT', 'BLENDER_EEVEE', 'BLENDER_WORKBENCH']);
export const FileFormatEnum = z.enum(['PNG', 'JPEG', 'OPEN_EXR', 'TIFF', 'WEBP', 'BMP']);

export const RenderSceneInput = z.object({
  output_path: z.string().min(1),
  resolution_x: z.number().int().positive().optional(),
  resolution_y: z.number().int().positive().optional(),
  resolution_percentage: z.number().int().min(1).max(200).optional(),
  samples: z.number().int().positive().optional(),
  engine: RenderEngineEnum.optional(),
  file_format: FileFormatEnum.default('PNG'),
  use_gpu: z.boolean().optional(),
  scene: z.string().optional(),
  camera: z.string().optional(),
  /** When true, the call returns immediately and progress is streamed via subscribe_render_progress. */
  background: z.boolean().default(false),
});

export const RenderAnimationInput = z.object({
  output_path: z.string().min(1).describe('Output file or directory; supports # frame placeholders'),
  frame_start: z.number().int().optional(),
  frame_end: z.number().int().optional(),
  frame_step: z.number().int().positive().default(1),
  resolution_x: z.number().int().positive().optional(),
  resolution_y: z.number().int().positive().optional(),
  samples: z.number().int().positive().optional(),
  engine: RenderEngineEnum.optional(),
  file_format: FileFormatEnum.default('PNG'),
  scene: z.string().optional(),
  background: z.boolean().default(true),
});

export const ViewportRenderInput = z.object({
  output_path: z.string().min(1),
  shading: z.enum(['SOLID', 'MATERIAL', 'RENDERED', 'WIREFRAME']).default('MATERIAL'),
  resolution_x: z.number().int().positive().optional(),
  resolution_y: z.number().int().positive().optional(),
});

export const GetRenderStatusInput = z.object({});
export const CancelRenderInput = z.object({});
