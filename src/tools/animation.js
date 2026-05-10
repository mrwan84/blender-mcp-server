import { defineTool } from '../middleware/logging.js';
import {
  ListAnimationsInput,
  SetKeyframeInput,
  DeleteKeyframeInput,
  PlayAnimationInput,
  PauseAnimationInput,
  StopAnimationInput,
  SetTimelineInput,
} from '../schemas/animation.js';

/** @param {import('../blender-client.js').BlenderClient} blender */
export const buildAnimationTools = (blender) => {
  const t = (def) => defineTool(def, blender);
  return [
    t({
      name: 'list_animations',
      category: 'animation',
      title: 'List Animations',
      description: 'Return actions, NLA tracks, and (optionally) keyframes for the file or object.',
      inputSchema: ListAnimationsInput,
      handler: async (args) => blender.call('animation.list', args),
    }),
    t({
      name: 'set_keyframe',
      category: 'animation',
      title: 'Set Keyframe',
      description:
        'Insert a keyframe on an object\'s data_path at the given frame; ' +
        'optionally set the value first and choose interpolation.',
      inputSchema: SetKeyframeInput,
      handler: async (args) => blender.call('animation.set_keyframe', args),
    }),
    t({
      name: 'delete_keyframe',
      category: 'animation',
      title: 'Delete Keyframe',
      description: 'Delete a keyframe at the given frame on an object\'s data_path.',
      inputSchema: DeleteKeyframeInput,
      handler: async (args) => blender.call('animation.delete_keyframe', args),
    }),
    t({
      name: 'play_animation',
      category: 'animation',
      title: 'Play Animation',
      description: 'Start playback (forward or reverse).',
      inputSchema: PlayAnimationInput,
      handler: async (args) => blender.call('animation.play', args),
    }),
    t({
      name: 'pause_animation',
      category: 'animation',
      title: 'Pause Animation',
      description: 'Pause playback.',
      inputSchema: PauseAnimationInput,
      handler: async () => blender.call('animation.pause', {}),
    }),
    t({
      name: 'stop_animation',
      category: 'animation',
      title: 'Stop Animation',
      description: 'Stop playback and rewind to start.',
      inputSchema: StopAnimationInput,
      handler: async () => blender.call('animation.stop', {}),
    }),
    t({
      name: 'set_timeline',
      category: 'animation',
      title: 'Set Timeline',
      description: 'Adjust timeline: frame_start, frame_end, current_frame, fps.',
      inputSchema: SetTimelineInput,
      handler: async (args) => blender.call('animation.set_timeline', args),
    }),
  ];
};
