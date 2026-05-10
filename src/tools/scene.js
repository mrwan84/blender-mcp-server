import { z } from 'zod';
import { defineTool } from '../middleware/logging.js';
import { loadConfig } from '../config/index.js';
import { safePath } from '../middleware/security.js';
import {
  GetSceneInfoInput,
  NewSceneInput,
  SwitchSceneInput,
  DeleteSceneInput,
  SaveBlendFileInput,
  OpenBlendFileInput,
  NewBlendFileInput,
} from '../schemas/scene.js';

/**
 * Build the list of scene-management tool definitions. Each is registered
 * with `server.registerTool(name, def, handler)` by the aggregator.
 *
 * @param {import('../blender-client.js').BlenderClient} blender
 */
export const buildSceneTools = (blender) => {
  const cfg = loadConfig();
  const tools = [];

  tools.push(
    defineTool(
      {
        name: 'get_scene_info',
        category: 'scene',
        title: 'Get Scene Info',
        description:
          'Inspect a scene: collections, objects, cameras, lights, materials, world, render settings.',
        inputSchema: GetSceneInfoInput,
        handler: async (args) => blender.call('scene.get_info', args),
      },
      blender,
    ),
  );

  tools.push(
    defineTool(
      {
        name: 'new_scene',
        category: 'scene',
        title: 'New Scene',
        description: 'Create a new Blender scene with the given name.',
        inputSchema: NewSceneInput,
        handler: async (args) => blender.call('scene.new', args),
      },
      blender,
    ),
  );

  tools.push(
    defineTool(
      {
        name: 'switch_scene',
        category: 'scene',
        title: 'Switch Active Scene',
        description: 'Make the named scene the active one.',
        inputSchema: SwitchSceneInput,
        handler: async (args) => blender.call('scene.switch', args),
      },
      blender,
    ),
  );

  tools.push(
    defineTool(
      {
        name: 'list_scenes',
        category: 'scene',
        title: 'List Scenes',
        description: 'List every scene in the current Blender file.',
        inputSchema: z.object({}),
        handler: async () => blender.call('scene.list', {}),
      },
      blender,
    ),
  );

  tools.push(
    defineTool(
      {
        name: 'delete_scene',
        category: 'scene',
        title: 'Delete Scene',
        description: 'Delete a scene by name. Refuses to delete the only remaining scene.',
        inputSchema: DeleteSceneInput,
        handler: async (args) => blender.call('scene.delete', args),
      },
      blender,
    ),
  );

  tools.push(
    defineTool(
      {
        name: 'save_blend_file',
        category: 'scene',
        title: 'Save .blend File',
        description: 'Save the current project to disk. Path is contained under project root.',
        inputSchema: SaveBlendFileInput,
        handler: async (args) => {
          const filepath = safePath(args.filepath, cfg.security.projectRoot);
          return blender.call('scene.save', { ...args, filepath });
        },
      },
      blender,
    ),
  );

  tools.push(
    defineTool(
      {
        name: 'open_blend_file',
        category: 'scene',
        title: 'Open .blend File',
        description: 'Open a .blend file from disk.',
        inputSchema: OpenBlendFileInput,
        handler: async (args) => {
          const filepath = safePath(args.filepath, cfg.security.projectRoot);
          return blender.call('scene.open', { ...args, filepath });
        },
      },
      blender,
    ),
  );

  tools.push(
    defineTool(
      {
        name: 'new_blend_file',
        category: 'scene',
        title: 'New .blend File',
        description: 'Reset Blender to a blank file (optionally factory defaults).',
        inputSchema: NewBlendFileInput,
        handler: async (args) => blender.call('scene.new_file', args),
      },
      blender,
    ),
  );

  return tools;
};
