import { defineTool } from '../middleware/logging.js';
import { loadConfig } from '../config/index.js';
import { safePath } from '../middleware/security.js';
import { ImportModelInput, ExportModelInput } from '../schemas/io.js';

/** @param {import('../blender-client.js').BlenderClient} blender */
export const buildIoTools = (blender) => {
  const t = (def) => defineTool(def, blender);
  const cfg = loadConfig();
  return [
    t({
      name: 'import_model',
      category: 'io',
      title: 'Import Model',
      description: 'Import an FBX/OBJ/GLTF/USD/Alembic/STL file into the current scene.',
      inputSchema: ImportModelInput,
      handler: async (args) => {
        const filepath = safePath(args.filepath, cfg.security.projectRoot);
        return blender.call('io.import', { ...args, filepath });
      },
    }),
    t({
      name: 'export_model',
      category: 'io',
      title: 'Export Model',
      description: 'Export the scene (or selection) to FBX/OBJ/GLTF/USD/STL.',
      inputSchema: ExportModelInput,
      handler: async (args) => {
        const filepath = safePath(args.filepath, cfg.security.projectRoot);
        return blender.call('io.export', { ...args, filepath });
      },
    }),
  ];
};
