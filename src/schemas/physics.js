import { z } from 'zod';

export const AddRigidBodyInput = z.object({
  object: z.string().min(1),
  type: z.enum(['ACTIVE', 'PASSIVE']).default('ACTIVE'),
  collision_shape: z
    .enum(['BOX', 'SPHERE', 'CAPSULE', 'CYLINDER', 'CONE', 'CONVEX_HULL', 'MESH'])
    .default('CONVEX_HULL'),
  mass: z.number().nonnegative().default(1.0),
  friction: z.number().min(0).max(1).default(0.5),
  restitution: z.number().min(0).max(1).default(0),
});

export const AddClothInput = z.object({
  object: z.string().min(1),
  preset: z.enum(['cotton', 'denim', 'leather', 'rubber', 'silk']).default('cotton'),
  quality: z.number().int().min(1).max(50).default(5),
  pin_group: z.string().optional(),
});

export const AddFluidInput = z.object({
  object: z.string().min(1),
  type: z.enum(['DOMAIN', 'FLOW', 'EFFECTOR']),
  domain_type: z.enum(['GAS', 'LIQUID']).optional(),
  flow_type: z.enum(['SMOKE', 'BOTH', 'FIRE', 'LIQUID']).optional(),
});

export const AddParticleSystemInput = z.object({
  object: z.string().min(1),
  name: z.string().default('ParticleSystem'),
  type: z.enum(['EMITTER', 'HAIR']).default('EMITTER'),
  count: z.number().int().positive().default(1000),
  frame_start: z.number().int().default(1),
  frame_end: z.number().int().default(200),
  lifetime: z.number().int().positive().default(50),
});

export const BakeSimulationInput = z.object({
  object: z.string().min(1).optional(),
  type: z.enum(['RIGID_BODY', 'CLOTH', 'FLUID', 'PARTICLES', 'ALL']).default('ALL'),
  frame_start: z.number().int().optional(),
  frame_end: z.number().int().optional(),
});
