import { defineTool } from '../middleware/logging.js';
import { loadConfig } from '../config/index.js';
import { safePath } from '../middleware/security.js';
import {
  RenderSceneInput,
  RenderAnimationInput,
  ViewportRenderInput,
  GetRenderStatusInput,
  CancelRenderInput,
} from '../schemas/render.js';

/** @param {import('../blender-client.js').BlenderClient} blender */
export const buildRenderingTools = (blender) => {
  const t = (def) => defineTool(def, blender);
  const cfg = loadConfig();
  return [
    t({
      name: 'render_scene',
      category: 'rendering',
      title: 'Render Scene',
      description:
        'Render a still image. Set background=true to return immediately and track ' +
        'progress via subscribe_render_progress.',
      inputSchema: RenderSceneInput,
      handler: async (args) => {
        const output_path = safePath(args.output_path, cfg.security.projectRoot);
        return blender.call(
          'rendering.render_scene',
          { ...args, output_path },
          // Long timeout — high-sample renders can run for many minutes.
          { timeoutMs: args.background ? 30_000 : 30 * 60_000 },
        );
      },
    }),
    t({
      name: 'render_animation',
      category: 'rendering',
      title: 'Render Animation',
      description:
        'Render a frame range to an image sequence (or single video file). Defaults to ' +
        'background mode; use subscribe_render_progress to track.',
      inputSchema: RenderAnimationInput,
      handler: async (args) => {
        const output_path = safePath(args.output_path, cfg.security.projectRoot);
        return blender.call('rendering.render_animation', { ...args, output_path });
      },
    }),
    t({
      name: 'viewport_render',
      category: 'rendering',
      title: 'Viewport Render',
      description: 'Capture a viewport screenshot (solid/material/rendered/wireframe).',
      inputSchema: ViewportRenderInput,
      handler: async (args) => {
        const output_path = safePath(args.output_path, cfg.security.projectRoot);
        return blender.call('rendering.viewport_render', { ...args, output_path });
      },
    }),
    t({
      name: 'get_render_status',
      category: 'rendering',
      title: 'Get Render Status',
      description: 'Return the active render\'s state, current frame, percentage done.',
      inputSchema: GetRenderStatusInput,
      handler: async () => blender.call('rendering.get_status', {}),
    }),
    t({
      name: 'cancel_render',
      category: 'rendering',
      title: 'Cancel Render',
      description: 'Cancel the active render, if any.',
      inputSchema: CancelRenderInput,
      handler: async () => blender.call('rendering.cancel', {}),
    }),
  ];
};
