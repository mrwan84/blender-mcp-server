import { defineTool } from '../middleware/logging.js';
import { loadConfig } from '../config/index.js';
import {
  assertOperatorAllowed,
  effectiveOperatorAllowlist,
} from '../middleware/security.js';
import { SecurityError } from '../utils/errors.js';
import {
  RunPythonInput,
  ExecuteOperatorInput,
  UndoInput,
  RedoInput,
  GetConsoleLogsInput,
  SearchBlenderDocsInput,
} from '../schemas/python.js';

/** @param {import('../blender-client.js').BlenderClient} blender */
export const buildAgentTools = (blender) => {
  const t = (def) => defineTool(def, blender);
  const cfg = loadConfig();

  return [
    t({
      name: 'run_python',
      category: 'agent',
      title: 'Run Python (sandboxed)',
      description:
        'Execute a Python snippet inside Blender via a sandboxed AST-allowlist evaluator. ' +
        'Disabled by default; enable with BLENDER_ENABLE_RUN_PYTHON=true. The sandbox blocks ' +
        'imports, dunders, and direct os/sys access; bpy is available.',
      inputSchema: RunPythonInput,
      handler: async (args) => {
        if (!cfg.security.enableRunPython) {
          throw new SecurityError(
            'run_python is disabled. Set BLENDER_ENABLE_RUN_PYTHON=true to enable.',
          );
        }
        const timeoutMs = Math.min(
          args.timeout_ms ?? cfg.security.runPythonTimeoutMs,
          cfg.security.runPythonTimeoutMs,
        );
        return blender.call(
          'agent.run_python',
          { ...args, timeout_ms: timeoutMs },
          { timeoutMs: timeoutMs + 2_000 },
        );
      },
    }),

    t({
      name: 'execute_blender_operator',
      category: 'agent',
      title: 'Execute Blender Operator',
      description:
        'Run a single bpy.ops operator (e.g. mesh.primitive_cube_add). Operator must be ' +
        'on the configured allowlist (BLENDER_OPERATOR_ALLOWLIST or built-in default).',
      inputSchema: ExecuteOperatorInput,
      handler: async (args) => {
        const allowlist = effectiveOperatorAllowlist(cfg.security.operatorAllowlist);
        assertOperatorAllowed(args.operator, allowlist);
        return blender.call('agent.execute_operator', args);
      },
    }),

    t({
      name: 'undo',
      category: 'agent',
      title: 'Undo',
      description: 'Undo the last N edits (default 1).',
      inputSchema: UndoInput,
      handler: async (args) => blender.call('agent.undo', args),
    }),

    t({
      name: 'redo',
      category: 'agent',
      title: 'Redo',
      description: 'Redo the last N undone edits (default 1).',
      inputSchema: RedoInput,
      handler: async (args) => blender.call('agent.redo', args),
    }),

    t({
      name: 'get_console_logs',
      category: 'agent',
      title: 'Get Console Logs',
      description: 'Return the most recent log lines captured from Blender (errors, warnings).',
      inputSchema: GetConsoleLogsInput,
      handler: async (args) => blender.call('agent.get_logs', args),
    }),

    t({
      name: 'search_blender_docs',
      category: 'agent',
      title: 'Search Blender Docs',
      description:
        'Substring search across an offline snapshot of the Blender Python API documentation ' +
        'shipped with this server. No network access at runtime.',
      inputSchema: SearchBlenderDocsInput,
      handler: async (args) => blender.call('agent.search_docs', args),
    }),
  ];
};
