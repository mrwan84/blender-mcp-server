import { defineTool } from '../middleware/logging.js';
import { CreateLightInput, ModifyLightInput, DeleteLightInput } from '../schemas/light.js';

/** @param {import('../blender-client.js').BlenderClient} blender */
export const buildLightingTools = (blender) => {
  const t = (def) => defineTool(def, blender);
  return [
    t({
      name: 'create_light',
      category: 'lighting',
      title: 'Create Light',
      description: 'Create a Point / Sun / Spot / Area light with full parameters.',
      inputSchema: CreateLightInput,
      handler: async (args) => blender.call('lighting.create', args),
    }),
    t({
      name: 'modify_light',
      category: 'lighting',
      title: 'Modify Light',
      description: 'Adjust intensity, color, shadow toggle, radius, and shape parameters.',
      inputSchema: ModifyLightInput,
      handler: async (args) => blender.call('lighting.modify', args),
    }),
    t({
      name: 'delete_light',
      category: 'lighting',
      title: 'Delete Light',
      description: 'Delete a light by name.',
      inputSchema: DeleteLightInput,
      handler: async (args) => blender.call('lighting.delete', args),
    }),
  ];
};
