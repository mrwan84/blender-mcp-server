import { defineTool } from '../middleware/logging.js';
import { SwitchModeInput, BrushStrokeInput } from '../schemas/sculpt.js';

/** @param {import('../blender-client.js').BlenderClient} blender */
export const buildSculptTools = (blender) => {
  const t = (def) => defineTool(def, blender);
  return [
    t({
      name: 'switch_mode',
      category: 'sculpt',
      title: 'Switch Mode',
      description:
        'Switch an object\'s edit mode (OBJECT/EDIT/SCULPT/POSE/WEIGHT_PAINT/TEXTURE_PAINT/VERTEX_PAINT).',
      inputSchema: SwitchModeInput,
      handler: async (args) => blender.call('sculpt.switch_mode', args),
    }),
    t({
      name: 'brush_stroke',
      category: 'sculpt',
      title: 'Brush Stroke',
      description: 'Apply a synthetic brush stroke (location/pressure/time path) to a sculpt object.',
      inputSchema: BrushStrokeInput,
      handler: async (args) => blender.call('sculpt.brush_stroke', args),
    }),
  ];
};
