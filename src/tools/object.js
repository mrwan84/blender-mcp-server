import { defineTool } from '../middleware/logging.js';
import {
  ListObjectsInput,
  GetObjectInfoInput,
  CreateObjectInput,
  ModifyObjectInput,
  DuplicateObjectInput,
  DeleteObjectInput,
  SelectObjectsInput,
  ParentObjectsInput,
  JoinObjectsInput,
  SeparateObjectInput,
} from '../schemas/object.js';

/** @param {import('../blender-client.js').BlenderClient} blender */
export const buildObjectTools = (blender) => {
  const t = (def) => defineTool(def, blender);

  return [
    t({
      name: 'list_objects',
      category: 'object',
      title: 'List Objects',
      description:
        'List every object in the (active or named) scene with name, type, transform, ' +
        'visibility, parent, and collection.',
      inputSchema: ListObjectsInput,
      handler: async (args) => blender.call('object.list', args),
    }),

    t({
      name: 'get_object_info',
      category: 'object',
      title: 'Get Object Info',
      description:
        'Detailed inspection of one object: geometry stats, materials, modifiers, ' +
        'animation, constraints (configurable).',
      inputSchema: GetObjectInfoInput,
      handler: async (args) => blender.call('object.get_info', args),
    }),

    t({
      name: 'create_object',
      category: 'object',
      title: 'Create Object',
      description:
        'Create a primitive object (cube, sphere, plane, cylinder, cone, torus, monkey, ' +
        'curve, text, empty) with full transform.',
      inputSchema: CreateObjectInput,
      handler: async (args) => blender.call('object.create', args),
    }),

    t({
      name: 'modify_object',
      category: 'object',
      title: 'Modify Object',
      description:
        'Rename, transform, change visibility, change parent, add/remove constraint.',
      inputSchema: ModifyObjectInput,
      handler: async (args) => blender.call('object.modify', args),
    }),

    t({
      name: 'duplicate_object',
      category: 'object',
      title: 'Duplicate Object',
      description: 'Linked or unlinked duplicate, optionally renamed and offset.',
      inputSchema: DuplicateObjectInput,
      handler: async (args) => blender.call('object.duplicate', args),
    }),

    t({
      name: 'delete_object',
      category: 'object',
      title: 'Delete Object',
      description: 'Delete an object; optionally delete its children too.',
      inputSchema: DeleteObjectInput,
      handler: async (args) => blender.call('object.delete', args),
    }),

    t({
      name: 'select_objects',
      category: 'object',
      title: 'Select Objects',
      description: 'Set/add/remove selection by name; optionally set the active object.',
      inputSchema: SelectObjectsInput,
      handler: async (args) => blender.call('object.select', args),
    }),

    t({
      name: 'parent_objects',
      category: 'object',
      title: 'Parent Objects',
      description:
        'Create a parent relationship (object/bone/vertex). Pass parent=null to clear.',
      inputSchema: ParentObjectsInput,
      handler: async (args) => blender.call('object.parent', args),
    }),

    t({
      name: 'join_objects',
      category: 'object',
      title: 'Join Objects',
      description: 'Join multiple meshes into one (the `active` object).',
      inputSchema: JoinObjectsInput,
      handler: async (args) => blender.call('object.join', args),
    }),

    t({
      name: 'separate_object',
      category: 'object',
      title: 'Separate Object',
      description: 'Split a mesh by loose parts, by material, or by selection.',
      inputSchema: SeparateObjectInput,
      handler: async (args) => blender.call('object.separate', args),
    }),
  ];
};
