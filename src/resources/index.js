import { ResourceTemplate } from '@modelcontextprotocol/sdk/server/mcp.js';
import { logger } from '../utils/logger.js';

/**
 * Helper: build a "blender://..."-flavored resource that, when read, calls a
 * single bridge method and wraps the result as a JSON content payload.
 *
 * @param {{
 *   name: string,
 *   uri: string,
 *   title: string,
 *   description: string,
 *   bridgeMethod: string,
 *   paramsFromUri?: (uri: URL, vars?: Record<string, string | string[]>) => unknown,
 * }} def
 * @param {import('../blender-client.js').BlenderClient} blender
 */
const simpleResource = (def, blender) => async (uri, vars) => {
  const params = def.paramsFromUri ? def.paramsFromUri(uri, vars) : {};
  const data = await blender.call(def.bridgeMethod, params);
  return {
    contents: [
      {
        uri: uri.href,
        mimeType: 'application/json',
        text: JSON.stringify(data, null, 2),
      },
    ],
  };
};

/**
 * Register every blender:// resource on the MCP server.
 *
 * @param {import('@modelcontextprotocol/sdk/server/mcp.js').McpServer} server
 * @param {import('../blender-client.js').BlenderClient} blender
 */
export const registerAllResources = (server, blender) => {
  const log = logger();

  const fixed = [
    {
      name: 'scene-current',
      uri: 'blender://scene/current',
      title: 'Current Scene',
      description: 'JSON snapshot of the active scene (lightweight: no geometry stats).',
      bridgeMethod: 'scene.get_info',
      paramsFromUri: () => ({}),
    },
    {
      name: 'scene-hierarchy',
      uri: 'blender://scene/hierarchy',
      title: 'Scene Hierarchy',
      description: 'Tree of collections and objects in the active scene.',
      bridgeMethod: 'scene.get_hierarchy',
      paramsFromUri: () => ({}),
    },
    {
      name: 'render-settings',
      uri: 'blender://render/settings',
      title: 'Render Settings',
      description: 'Active scene\'s render engine, samples, resolution, output settings.',
      bridgeMethod: 'rendering.get_settings',
      paramsFromUri: () => ({}),
    },
    {
      name: 'animation-timeline',
      uri: 'blender://animation/timeline',
      title: 'Animation Timeline',
      description: 'Frame range, fps, current frame, action summary.',
      bridgeMethod: 'animation.get_timeline',
      paramsFromUri: () => ({}),
    },
    {
      name: 'geometry-stats',
      uri: 'blender://stats/geometry',
      title: 'Geometry Statistics',
      description: 'Per-object vertex/edge/face counts and totals.',
      bridgeMethod: 'scene.get_geometry_stats',
      paramsFromUri: () => ({}),
    },
    {
      name: 'asset-library',
      uri: 'blender://assets/library',
      title: 'Asset Library',
      description: 'All assets across configured asset libraries.',
      bridgeMethod: 'assets.list',
      paramsFromUri: () => ({ type: 'ALL' }),
    },
    {
      name: 'active-selection',
      uri: 'blender://selection/active',
      title: 'Active Selection',
      description: 'Currently selected objects with active object highlighted.',
      bridgeMethod: 'object.get_selection',
      paramsFromUri: () => ({}),
    },
  ];

  for (const def of fixed) {
    server.registerResource(
      def.name,
      def.uri,
      { title: def.title, description: def.description, mimeType: 'application/json' },
      simpleResource(def, blender),
    );
  }

  // Per-material resource: blender://materials/{name}
  server.registerResource(
    'material',
    new ResourceTemplate('blender://materials/{name}', { list: undefined }),
    {
      title: 'Material Graph',
      description: 'Shader node graph of a single material, fetched by name.',
      mimeType: 'application/json',
    },
    async (uri, vars) => {
      const name = Array.isArray(vars?.name) ? vars.name[0] : vars?.name;
      if (!name) {
        return {
          contents: [
            {
              uri: uri.href,
              mimeType: 'application/json',
              text: JSON.stringify({ error: 'Missing material name' }),
            },
          ],
        };
      }
      const data = await blender.call('material.get_graph', { name });
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: 'application/json',
            text: JSON.stringify(data, null, 2),
          },
        ],
      };
    },
  );

  log.info({ count: fixed.length + 1 }, 'registered resources');
};
