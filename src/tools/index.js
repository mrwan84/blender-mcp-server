import { buildSceneTools } from './scene.js';
import { buildObjectTools } from './object.js';
import { buildCollectionTools } from './collection.js';
import { buildMeshTools } from './mesh.js';
import { buildMaterialTools } from './material.js';
import { buildGeometryNodesTools } from './geometry-nodes.js';
import { buildAnimationTools } from './animation.js';
import { buildCameraTools } from './camera.js';
import { buildLightingTools } from './lighting.js';
import { buildRenderingTools } from './rendering.js';
import { buildPhysicsTools } from './physics.js';
import { buildSculptTools } from './sculpt.js';
import { buildAssetTools } from './assets.js';
import { buildIoTools } from './io.js';
import { buildAgentTools } from './agent.js';
import { buildEventTools } from './events.js';
import { logger } from '../utils/logger.js';

/**
 * Aggregate every tool category and register each tool on the McpServer.
 *
 * The MCP TS SDK accepts `inputSchema` as a Zod object; it converts it to
 * JSON Schema for the `tools/list` response. We adapt that here by passing
 * `inputSchema.shape` (or the schema itself for non-object schemas).
 *
 * @param {import('@modelcontextprotocol/sdk/server/mcp.js').McpServer} server
 * @param {import('../blender-client.js').BlenderClient} blender
 */
export const registerAllTools = (server, blender) => {
  const log = logger();
  const builders = [
    buildSceneTools,
    buildObjectTools,
    buildCollectionTools,
    buildMeshTools,
    buildMaterialTools,
    buildGeometryNodesTools,
    buildAnimationTools,
    buildCameraTools,
    buildLightingTools,
    buildRenderingTools,
    buildPhysicsTools,
    buildSculptTools,
    buildAssetTools,
    buildIoTools,
    buildAgentTools,
    buildEventTools,
  ];

  let count = 0;
  for (const build of builders) {
    const tools = build(blender);
    for (const tool of tools) {
      // Adapt Zod -> the SDK's expected `inputSchema` form. The SDK accepts a
      // Zod-shape object and handles JSON Schema conversion internally.
      const shape =
        tool.inputSchema && typeof tool.inputSchema === 'object' && 'shape' in tool.inputSchema
          ? tool.inputSchema.shape
          : {};
      server.registerTool(
        tool.name,
        {
          title: tool.title,
          description: tool.description,
          inputSchema: shape,
        },
        tool.handler,
      );
      count += 1;
    }
  }
  log.info({ count }, 'registered tools');
};
