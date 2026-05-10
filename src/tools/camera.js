import { defineTool } from '../middleware/logging.js';
import {
  CreateCameraInput,
  SetActiveCameraInput,
  MoveCameraInput,
  FrameSelectedInput,
  SetCameraPropertiesInput,
} from '../schemas/camera.js';

/** @param {import('../blender-client.js').BlenderClient} blender */
export const buildCameraTools = (blender) => {
  const t = (def) => defineTool(def, blender);
  return [
    t({
      name: 'create_camera',
      category: 'camera',
      title: 'Create Camera',
      description: 'Create a camera with the given location, orientation, and type.',
      inputSchema: CreateCameraInput,
      handler: async (args) => blender.call('camera.create', args),
    }),
    t({
      name: 'set_active_camera',
      category: 'camera',
      title: 'Set Active Camera',
      description: 'Make the named camera the active scene camera.',
      inputSchema: SetActiveCameraInput,
      handler: async (args) => blender.call('camera.set_active', args),
    }),
    t({
      name: 'move_camera',
      category: 'camera',
      title: 'Move Camera',
      description: 'Update a camera\'s location, rotation, or scale.',
      inputSchema: MoveCameraInput,
      handler: async (args) => blender.call('camera.move', args),
    }),
    t({
      name: 'frame_selected',
      category: 'camera',
      title: 'Frame Selected',
      description: 'Auto-frame the currently selected objects from the named (or active) camera.',
      inputSchema: FrameSelectedInput,
      handler: async (args) => blender.call('camera.frame_selected', args),
    }),
    t({
      name: 'set_camera_properties',
      category: 'camera',
      title: 'Set Camera Properties',
      description: 'Adjust focal length, sensor, clipping, and depth-of-field.',
      inputSchema: SetCameraPropertiesInput,
      handler: async (args) => blender.call('camera.set_properties', args),
    }),
  ];
};
