import { describe, it, expect } from 'vitest';
import {
  Vector3Schema,
  RGBASchema,
  RGBSchema,
  TransformSchema,
  BoundsSchema,
  VisibilitySchema,
} from '../../../src/schemas/common.js';

describe('Vector3Schema', () => {
  it('accepts a 3-tuple of numbers', () => {
    expect(Vector3Schema.parse([1, 2, 3])).toEqual([1, 2, 3]);
  });
  it('rejects wrong length', () => {
    expect(Vector3Schema.safeParse([1, 2]).success).toBe(false);
    expect(Vector3Schema.safeParse([1, 2, 3, 4]).success).toBe(false);
  });
  it('rejects non-numbers', () => {
    expect(Vector3Schema.safeParse([1, '2', 3]).success).toBe(false);
  });
});

describe('RGBASchema', () => {
  it('accepts values in 0..1', () => {
    expect(RGBASchema.parse([0, 0.5, 1, 1])).toEqual([0, 0.5, 1, 1]);
  });
  it('rejects values outside 0..1', () => {
    expect(RGBASchema.safeParse([0, 0.5, 1.5, 1]).success).toBe(false);
    expect(RGBASchema.safeParse([0, 0.5, -0.1, 1]).success).toBe(false);
  });
});

describe('RGBSchema', () => {
  it('accepts a 3-tuple', () => {
    expect(RGBSchema.parse([0.5, 0.5, 0.5])).toEqual([0.5, 0.5, 0.5]);
  });
});

describe('TransformSchema', () => {
  it('accepts an empty object (all fields optional)', () => {
    expect(TransformSchema.parse({})).toEqual({});
  });
  it('round-trips a full transform', () => {
    const t = { location: [1, 2, 3], rotation_euler: [0, 0, 0], scale: [1, 1, 1] };
    expect(TransformSchema.parse(t)).toEqual(t);
  });
});

describe('BoundsSchema', () => {
  it('parses a min/max bounds', () => {
    expect(BoundsSchema.parse({ min: [0, 0, 0], max: [1, 1, 1] })).toEqual({
      min: [0, 0, 0],
      max: [1, 1, 1],
    });
  });
});

describe('VisibilitySchema', () => {
  it('accepts partial visibility flags', () => {
    expect(VisibilitySchema.parse({ hide_viewport: true })).toEqual({ hide_viewport: true });
  });
});
