import { describe, it, expect } from 'vitest';
import {
  MCPError,
  ValidationError,
  ConnectionError,
  TimeoutError,
  RateLimitError,
  SecurityError,
  BlenderError,
  toMCPError,
} from '../../../src/utils/errors.js';

describe('error hierarchy', () => {
  it('all subclasses extend MCPError', () => {
    expect(new ValidationError('x')).toBeInstanceOf(MCPError);
    expect(new ConnectionError('x')).toBeInstanceOf(MCPError);
    expect(new TimeoutError('x')).toBeInstanceOf(MCPError);
    expect(new RateLimitError('x')).toBeInstanceOf(MCPError);
    expect(new SecurityError('x')).toBeInstanceOf(MCPError);
    expect(new BlenderError('x')).toBeInstanceOf(MCPError);
  });

  it('attaches expected codes', () => {
    expect(new ValidationError('x').code).toBe('VALIDATION_ERROR');
    expect(new ConnectionError('x').code).toBe('CONNECTION_ERROR');
    expect(new TimeoutError('x').code).toBe('TIMEOUT_ERROR');
    expect(new RateLimitError('x').code).toBe('RATE_LIMIT_ERROR');
    expect(new SecurityError('x').code).toBe('SECURITY_ERROR');
    expect(new BlenderError('x').code).toBe('BLENDER_ERROR');
  });

  it('marks transient errors as retryable', () => {
    expect(new ConnectionError('x').retryable).toBe(true);
    expect(new TimeoutError('x').retryable).toBe(true);
    expect(new RateLimitError('x').retryable).toBe(true);
    expect(new ValidationError('x').retryable).toBe(false);
    expect(new SecurityError('x').retryable).toBe(false);
  });

  it('toJSON omits stack traces', () => {
    const err = new ValidationError('bad input', { field: 'x' });
    const json = err.toJSON();
    expect(json).toEqual({
      name: 'ValidationError',
      code: 'VALIDATION_ERROR',
      message: 'bad input',
      statusCode: -32602,
      retryable: false,
      data: { field: 'x' },
    });
  });
});

describe('toMCPError', () => {
  it('passes typed errors through', () => {
    const e = new ValidationError('x');
    expect(toMCPError(e)).toBe(e);
  });
  it('wraps native Error in InternalError', () => {
    const wrapped = toMCPError(new Error('boom'));
    expect(wrapped.code).toBe('INTERNAL_ERROR');
    expect(wrapped.message).toBe('boom');
  });
  it('wraps unknown values', () => {
    const wrapped = toMCPError('not an error');
    expect(wrapped.code).toBe('INTERNAL_ERROR');
    expect(wrapped.data?.value).toBe('not an error');
  });
});
