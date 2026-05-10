import { defineTool } from '../middleware/logging.js';
import {
  CreateGeometryNodesSetupInput,
  ModifyGeometryNodesInput,
  EvaluateGeometryNodesInput,
} from '../schemas/geometry-nodes.js';

/** @param {import('../blender-client.js').BlenderClient} blender */
export const buildGeometryNodesTools = (blender) => {
  const t = (def) => defineTool(def, blender);
  return [
    t({
      name: 'create_geometry_nodes_setup',
      category: 'geometry_nodes',
      title: 'Create Geometry Nodes Setup',
      description: 'Add a Geometry Nodes modifier on an object with a starter node tree.',
      inputSchema: CreateGeometryNodesSetupInput,
      handler: async (args) => blender.call('geometry_nodes.create', args),
    }),
    t({
      name: 'modify_geometry_nodes',
      category: 'geometry_nodes',
      title: 'Modify Geometry Nodes',
      description: 'Add or remove nodes/links in a Geometry Nodes tree, set input values.',
      inputSchema: ModifyGeometryNodesInput,
      handler: async (args) => blender.call('geometry_nodes.modify', args),
    }),
    t({
      name: 'evaluate_geometry_nodes',
      category: 'geometry_nodes',
      title: 'Evaluate Geometry Nodes',
      description: 'Force depsgraph evaluation of an object\'s Geometry Nodes tree.',
      inputSchema: EvaluateGeometryNodesInput,
      handler: async (args) => blender.call('geometry_nodes.evaluate', args),
    }),
  ];
};
