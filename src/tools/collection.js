import { defineTool } from '../middleware/logging.js';
import {
  ListCollectionsInput,
  CreateCollectionInput,
  DeleteCollectionInput,
  MoveObjectToCollectionInput,
} from '../schemas/collection.js';

/** @param {import('../blender-client.js').BlenderClient} blender */
export const buildCollectionTools = (blender) => {
  const t = (def) => defineTool(def, blender);
  return [
    t({
      name: 'list_collections',
      category: 'collection',
      title: 'List Collections',
      description: 'List collections in the (active or named) scene with their hierarchy.',
      inputSchema: ListCollectionsInput,
      handler: async (args) => blender.call('collection.list', args),
    }),
    t({
      name: 'create_collection',
      category: 'collection',
      title: 'Create Collection',
      description: 'Create a collection, optionally as a child of an existing one.',
      inputSchema: CreateCollectionInput,
      handler: async (args) => blender.call('collection.create', args),
    }),
    t({
      name: 'delete_collection',
      category: 'collection',
      title: 'Delete Collection',
      description: 'Delete a collection (optionally with all children + objects).',
      inputSchema: DeleteCollectionInput,
      handler: async (args) => blender.call('collection.delete', args),
    }),
    t({
      name: 'move_object_to_collection',
      category: 'collection',
      title: 'Move Object to Collection',
      description: 'Move an object into a collection (optionally unlinking from others).',
      inputSchema: MoveObjectToCollectionInput,
      handler: async (args) => blender.call('collection.move_object', args),
    }),
  ];
};
