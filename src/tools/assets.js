import { defineTool } from '../middleware/logging.js';
import { ListAssetsInput, ImportAssetInput, SearchAssetsInput } from '../schemas/asset.js';

/** @param {import('../blender-client.js').BlenderClient} blender */
export const buildAssetTools = (blender) => {
  const t = (def) => defineTool(def, blender);
  return [
    t({
      name: 'list_assets',
      category: 'assets',
      title: 'List Assets',
      description: 'List assets across configured libraries (filterable by type).',
      inputSchema: ListAssetsInput,
      handler: async (args) => blender.call('assets.list', args),
    }),
    t({
      name: 'import_asset',
      category: 'assets',
      title: 'Import Asset',
      description: 'Append (or link) a named asset from a configured library into the file.',
      inputSchema: ImportAssetInput,
      handler: async (args) => blender.call('assets.import', args),
    }),
    t({
      name: 'search_assets',
      category: 'assets',
      title: 'Search Assets',
      description: 'Substring search across the asset libraries\' indices.',
      inputSchema: SearchAssetsInput,
      handler: async (args) => blender.call('assets.search', args),
    }),
  ];
};
