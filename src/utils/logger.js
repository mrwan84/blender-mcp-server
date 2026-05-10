import pino from 'pino';
import { loadConfig } from '../config/index.js';

let rootLogger = null;

const buildLogger = () => {
  const cfg = loadConfig();
  const level = cfg.log.level;
  const isPretty = cfg.log.format === 'pretty';

  // Pino is wired to stderr because stdout is reserved for the MCP stdio
  // transport — any stray byte on stdout would corrupt the protocol.
  return pino(
    {
      level,
      base: { service: 'blender-mcp-server' },
      timestamp: pino.stdTimeFunctions.isoTime,
      formatters: {
        level: (label) => ({ level: label }),
      },
    },
    isPretty
      ? pino.transport({
          target: 'pino-pretty',
          options: {
            colorize: true,
            translateTime: 'SYS:standard',
            ignore: 'pid,hostname',
            destination: 2,
          },
        })
      : pino.destination(2),
  );
};

export const logger = () => {
  if (!rootLogger) rootLogger = buildLogger();
  return rootLogger;
};

/**
 * Create a child logger with bound context — typical use is one per request,
 * so every log line for the request shares a `requestId`, `tool`, etc.
 */
export const childLogger = (bindings) => logger().child(bindings);

/** Test-only reset hook. */
export const resetLoggerForTests = () => {
  rootLogger = null;
};
