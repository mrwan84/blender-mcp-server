import { z } from 'zod';

/**
 * Centralized configuration schema. Driven from process.env via {@link loadConfig}.
 * Every value is validated; invalid env vars cause server bootstrap to fail loudly.
 */
export const ConfigSchema = z.object({
  bridge: z.object({
    host: z.string().min(1).default('127.0.0.1'),
    port: z.number().int().min(1).max(65535).default(9876),
    path: z.string().startsWith('/').default('/mcp'),
    rpcTimeoutMs: z.number().int().positive().default(30_000),
    heartbeatIntervalMs: z.number().int().positive().default(15_000),
    heartbeatTimeoutMs: z.number().int().positive().default(30_000),
    reconnectBaseMs: z.number().int().positive().default(500),
    reconnectMaxMs: z.number().int().positive().default(15_000),
  }),
  log: z.object({
    level: z
      .enum(['silent', 'trace', 'debug', 'info', 'warn', 'error', 'fatal'])
      .default('info'),
    format: z.enum(['pretty', 'json']).default('json'),
    debug: z.boolean().default(false),
  }),
  security: z.object({
    projectRoot: z.string().nullable().default(null),
    operatorAllowlist: z.array(z.string()).default([]),
    enableRunPython: z.boolean().default(false),
    runPythonTimeoutMs: z.number().int().positive().default(10_000),
  }),
  rateLimit: z.object({
    capacity: z.number().int().positive().default(60),
    refillPerSec: z.number().positive().default(20),
  }),
});

/** @typedef {z.infer<typeof ConfigSchema>} Config */
