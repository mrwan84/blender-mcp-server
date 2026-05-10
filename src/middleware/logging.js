import { newRequestId } from '../utils/id.js';
import { childLogger } from '../utils/logger.js';
import { validate } from './validation.js';
import { toMcpErrorResponse, toMcpSuccessResponse } from './error.js';
import { getRateLimiter } from './rate-limit.js';
import { loadConfig } from '../config/index.js';

/**
 * `defineTool` is the single place every tool is wired. It:
 *   1. Picks up a category-scoped rate-limit bucket.
 *   2. Generates a per-call requestId and child logger.
 *   3. Validates `args` against the input Zod schema.
 *   4. Invokes the handler with (validatedArgs, ctx) where ctx exposes
 *      log, blender (the shared client), requestId.
 *   5. Validates the handler's result against the output Zod schema.
 *   6. Maps thrown errors to MCP error envelopes; logs structured outcome.
 *
 * @template TIn, TOut
 * @param {{
 *   name: string,
 *   category: string,
 *   title: string,
 *   description: string,
 *   inputSchema: import('zod').ZodTypeAny,
 *   outputSchema?: import('zod').ZodTypeAny,
 *   handler: (args: TIn, ctx: {
 *     log: import('pino').Logger,
 *     requestId: string,
 *     blender: import('../blender-client.js').BlenderClient,
 *   }) => Promise<TOut>,
 * }} def
 * @param {import('../blender-client.js').BlenderClient} blender
 * @returns {{
 *   name: string,
 *   title: string,
 *   description: string,
 *   inputSchema: import('zod').ZodTypeAny,
 *   handler: (rawArgs: unknown) => Promise<unknown>,
 * }}
 */
export const defineTool = (def, blender) => {
  const cfg = loadConfig();
  const limiter = getRateLimiter(cfg.rateLimit);

  const handler = async (rawArgs) => {
    const requestId = newRequestId();
    const log = childLogger({ tool: def.name, requestId, category: def.category });
    const startedAt = performance.now();
    try {
      limiter.consume(def.category);
      const args = validate(def.inputSchema, rawArgs ?? {}, `${def.name} args`);
      log.debug({ args }, 'tool invoked');
      const result = await def.handler(args, { log, requestId, blender });
      const validated = def.outputSchema
        ? validate(def.outputSchema, result, `${def.name} result`)
        : result;
      log.info(
        { durationMs: Math.round(performance.now() - startedAt), status: 'ok' },
        'tool ok',
      );
      return toMcpSuccessResponse(validated);
    } catch (err) {
      log.warn(
        {
          durationMs: Math.round(performance.now() - startedAt),
          status: 'error',
          err: err instanceof Error ? { name: err.name, message: err.message } : err,
        },
        'tool error',
      );
      return toMcpErrorResponse(err);
    }
  };

  return {
    name: def.name,
    title: def.title,
    description: def.description,
    inputSchema: def.inputSchema,
    handler,
  };
};
