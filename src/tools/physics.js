import { defineTool } from '../middleware/logging.js';
import {
  AddRigidBodyInput,
  AddClothInput,
  AddFluidInput,
  AddParticleSystemInput,
  BakeSimulationInput,
} from '../schemas/physics.js';

/** @param {import('../blender-client.js').BlenderClient} blender */
export const buildPhysicsTools = (blender) => {
  const t = (def) => defineTool(def, blender);
  return [
    t({
      name: 'add_rigidbody',
      category: 'physics',
      title: 'Add Rigid Body',
      description: 'Add a rigid body (active or passive) with shape, mass, friction, restitution.',
      inputSchema: AddRigidBodyInput,
      handler: async (args) => blender.call('physics.add_rigidbody', args),
    }),
    t({
      name: 'add_cloth_simulation',
      category: 'physics',
      title: 'Add Cloth Simulation',
      description: 'Add a cloth modifier with a preset, quality, and optional pin group.',
      inputSchema: AddClothInput,
      handler: async (args) => blender.call('physics.add_cloth', args),
    }),
    t({
      name: 'add_fluid_simulation',
      category: 'physics',
      title: 'Add Fluid Simulation',
      description: 'Configure an object as a fluid Domain, Flow source, or Effector.',
      inputSchema: AddFluidInput,
      handler: async (args) => blender.call('physics.add_fluid', args),
    }),
    t({
      name: 'add_particle_system',
      category: 'physics',
      title: 'Add Particle System',
      description: 'Add an emitter or hair particle system with basic counts and frames.',
      inputSchema: AddParticleSystemInput,
      handler: async (args) => blender.call('physics.add_particles', args),
    }),
    t({
      name: 'bake_simulation',
      category: 'physics',
      title: 'Bake Simulation',
      description: 'Bake caches for rigid body / cloth / fluid / particles (or all).',
      inputSchema: BakeSimulationInput,
      // Baking can be expensive; allow up to 30 minutes.
      handler: async (args) => blender.call('physics.bake', args, { timeoutMs: 30 * 60_000 }),
    }),
  ];
};
