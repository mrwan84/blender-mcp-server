import { defineTool } from '../middleware/logging.js';
import { loadConfig } from '../config/index.js';
import { safePath } from '../middleware/security.js';
import {
  ListMaterialsInput,
  CreateMaterialInput,
  DeleteMaterialInput,
  ApplyMaterialInput,
  EditMaterialNodesInput,
  ListTexturesInput,
  AssignTextureInput,
} from '../schemas/material.js';

/** @param {import('../blender-client.js').BlenderClient} blender */
export const buildMaterialTools = (blender) => {
  const t = (def) => defineTool(def, blender);
  const cfg = loadConfig();
  return [
    t({
      name: 'list_materials',
      category: 'material',
      title: 'List Materials',
      description: 'List materials in the file (optionally only those used by an object).',
      inputSchema: ListMaterialsInput,
      handler: async (args) => blender.call('material.list', args),
    }),
    t({
      name: 'create_material',
      category: 'material',
      title: 'Create Material',
      description: 'Create a Principled BSDF material with the given parameters.',
      inputSchema: CreateMaterialInput,
      handler: async (args) => blender.call('material.create', args),
    }),
    t({
      name: 'delete_material',
      category: 'material',
      title: 'Delete Material',
      description: 'Delete a material; optionally unlink from any object slots first.',
      inputSchema: DeleteMaterialInput,
      handler: async (args) => blender.call('material.delete', args),
    }),
    t({
      name: 'apply_material',
      category: 'material',
      title: 'Apply Material',
      description: 'Assign a material to an object slot (appends if slot is omitted).',
      inputSchema: ApplyMaterialInput,
      handler: async (args) => blender.call('material.apply', args),
    }),
    t({
      name: 'edit_material_nodes',
      category: 'material',
      title: 'Edit Material Node Graph',
      description:
        'Add/remove nodes and links in a material\'s shader graph; set node input values.',
      inputSchema: EditMaterialNodesInput,
      handler: async (args) => blender.call('material.edit_nodes', args),
    }),
    t({
      name: 'list_textures',
      category: 'material',
      title: 'List Textures',
      description: 'List all texture/image data-blocks in the current Blender file.',
      inputSchema: ListTexturesInput,
      handler: async () => blender.call('material.list_textures', {}),
    }),
    t({
      name: 'assign_texture',
      category: 'material',
      title: 'Assign Texture',
      description:
        'Load an image from disk and connect it to a material socket (defaults to Base Color).',
      inputSchema: AssignTextureInput,
      handler: async (args) => {
        const image_path = safePath(args.image_path, cfg.security.projectRoot);
        return blender.call('material.assign_texture', { ...args, image_path });
      },
    }),
  ];
};
