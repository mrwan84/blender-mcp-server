#!/usr/bin/env node
/**
 * Blender MCP Server — entry point.
 *
 * Bootstraps the MCP server, the Blender WebSocket client, and registers
 * every tool, resource, and prompt. Talks to MCP clients over the stdio
 * transport (the standard for Claude Desktop / MCP Inspector).
 */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { loadConfig } from './config/index.js';
import { logger } from './utils/logger.js';
import { getBlenderClient } from './blender-client.js';
import { registerAllTools } from './tools/index.js';
import { registerAllResources } from './resources/index.js';
import { registerAllPrompts } from './prompts/index.js';

const SERVER_NAME = 'blender-mcp-server';
const SERVER_VERSION = '1.0.0';

const main = async () => {
  const cfg = loadConfig();
  const log = logger();
  log.info(
    { version: SERVER_VERSION, bridge: `${cfg.bridge.host}:${cfg.bridge.port}${cfg.bridge.path}` },
    'starting blender-mcp-server',
  );

  const blender = getBlenderClient(cfg);

  // Try the first connection eagerly so the operator gets a clear error
  // if Blender's bridge addon isn't running. Subsequent disconnects are
  // handled silently by the transport layer's reconnect loop.
  try {
    await blender.connect();
    log.info('connected to Blender bridge');
  } catch (err) {
    log.warn(
      { err: err instanceof Error ? err.message : String(err) },
      'Blender bridge unreachable on startup — server will still start and reconnect on demand',
    );
  }

  const server = new McpServer(
    { name: SERVER_NAME, version: SERVER_VERSION },
    {
      instructions:
        'Control Blender via MCP. Use the provided tools to inspect scenes, ' +
        'create and modify 3D objects, manage materials, render, animate, and more. ' +
        'Tools are grouped by category (scene, object, mesh, material, etc.). ' +
        'Resources expose live scene state under blender:// URIs. ' +
        'Prompts provide structured templates for common Blender workflows.',
    },
  );

  registerAllTools(server, blender);
  registerAllResources(server, blender);
  registerAllPrompts(server);

  log.info('mcp server constructed — connecting stdio transport');
  const transport = new StdioServerTransport();
  await server.connect(transport);
  log.info('mcp server ready');

  const shutdown = async (signal) => {
    log.info({ signal }, 'shutting down');
    try {
      await server.close();
    } catch (err) {
      log.warn({ err }, 'error closing mcp server');
    }
    try {
      await blender.disconnect();
    } catch (err) {
      log.warn({ err }, 'error disconnecting from Blender');
    }
    process.exit(0);
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
};

main().catch((err) => {
  // We can't use the structured logger here because the failure may have
  // happened before it was initialized.
  process.stderr.write(`[blender-mcp-server] fatal: ${err?.stack || err}\n`);
  process.exit(1);
});
