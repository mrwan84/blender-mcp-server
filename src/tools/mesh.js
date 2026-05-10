import { defineTool } from '../middleware/logging.js';
import {
  EditMeshInput,
  AddModifierInput,
  ApplyModifierInput,
  RemoveModifierInput,
} from '../schemas/mesh.js';

/** @param {import('../blender-client.js').BlenderClient} blender */
export const buildMeshTools = (blender) => {
  const t = (def) => defineTool(def, blender);
  return [
    t({
      name: 'edit_mesh',
      category: 'mesh',
      title: 'Edit Mesh',
      description:
        'Run a single mesh-edit operation (extrude/inset/bevel/subdivide/merge/dissolve/' +
        'triangulate/decimate) on the named mesh, scoped to a selection.',
      inputSchema: EditMeshInput,
      handler: async (args) => blender.call('mesh.edit', args),
    }),
    t({
      name: 'add_modifier',
      category: 'mesh',
      title: 'Add Modifier',
      description:
        'Add a modifier to an object. Supports SUBSURF, BOOLEAN, MIRROR, ARRAY, BEVEL, ' +
        'SOLIDIFY, REMESH, SHRINKWRAP, NODES (geometry nodes).',
      inputSchema: AddModifierInput,
      handler: async (args) => blender.call('mesh.add_modifier', args),
    }),
    t({
      name: 'apply_modifier',
      category: 'mesh',
      title: 'Apply Modifier',
      description: 'Apply (bake) a modifier into the underlying mesh data.',
      inputSchema: ApplyModifierInput,
      handler: async (args) => blender.call('mesh.apply_modifier', args),
    }),
    t({
      name: 'remove_modifier',
      category: 'mesh',
      title: 'Remove Modifier',
      description: 'Remove a modifier from an object without applying it.',
      inputSchema: RemoveModifierInput,
      handler: async (args) => blender.call('mesh.remove_modifier', args),
    }),
  ];
};
