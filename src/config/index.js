import { config as loadDotenv } from 'dotenv';
import { ConfigSchema } from './schema.js';

/** @type {import('zod').infer<typeof ConfigSchema> | null} */
let cached = null;

const parseBool = (raw, fallback) => {
  if (raw == null || raw === '') return fallback;
  const v = String(raw).trim().toLowerCase();
  if (['1', 'true', 'yes', 'on'].includes(v)) return true;
  if (['0', 'false', 'no', 'off'].includes(v)) return false;
  return fallback;
};

const parseInteger = (raw, fallback) => {
  if (raw == null || raw === '') return fallback;
  const n = Number(raw);
  return Number.isFinite(n) ? Math.trunc(n) : fallback;
};

const parseFloatOr = (raw, fallback) => {
  if (raw == null || raw === '') return fallback;
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
};

const parseList = (raw) => {
  if (raw == null || raw === '') return [];
  return String(raw)
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
};

/**
 * Load and validate config from process.env.
 * Reads .env from the current working directory if present, but never overrides
 * an already-set environment variable (so Docker / systemd env wins).
 */
export const loadConfig = () => {
  if (cached) return cached;
  loadDotenv();

  const debug = parseBool(process.env.BLENDER_MCP_DEBUG, false);
  const explicitLevel = process.env.LOG_LEVEL;
  const explicitFormat = process.env.LOG_FORMAT;

  const raw = {
    bridge: {
      host: process.env.BLENDER_BRIDGE_HOST || '127.0.0.1',
      port: parseInteger(process.env.BLENDER_BRIDGE_PORT, 9876),
      path: process.env.BLENDER_BRIDGE_PATH || '/mcp',
      rpcTimeoutMs: parseInteger(process.env.BLENDER_RPC_TIMEOUT_MS, 30_000),
      heartbeatIntervalMs: parseInteger(process.env.BLENDER_HEARTBEAT_INTERVAL_MS, 15_000),
      heartbeatTimeoutMs: parseInteger(process.env.BLENDER_HEARTBEAT_TIMEOUT_MS, 30_000),
      reconnectBaseMs: parseInteger(process.env.BLENDER_RECONNECT_BASE_MS, 500),
      reconnectMaxMs: parseInteger(process.env.BLENDER_RECONNECT_MAX_MS, 15_000),
    },
    log: {
      level: debug ? 'debug' : (explicitLevel ?? 'info'),
      format: debug ? 'pretty' : (explicitFormat ?? 'json'),
      debug,
    },
    security: {
      projectRoot: process.env.BLENDER_PROJECT_ROOT ? process.env.BLENDER_PROJECT_ROOT : null,
      operatorAllowlist: parseList(process.env.BLENDER_OPERATOR_ALLOWLIST),
      enableRunPython: parseBool(process.env.BLENDER_ENABLE_RUN_PYTHON, false),
      runPythonTimeoutMs: parseInteger(process.env.BLENDER_RUN_PYTHON_TIMEOUT_MS, 10_000),
    },
    rateLimit: {
      capacity: parseInteger(process.env.BLENDER_RATE_LIMIT_CAPACITY, 60),
      refillPerSec: parseFloatOr(process.env.BLENDER_RATE_LIMIT_REFILL_PER_SEC, 20),
    },
  };

  cached = ConfigSchema.parse(raw);
  return cached;
};

/** Reset cached config (test-only). */
export const resetConfigCache = () => {
  cached = null;
};
