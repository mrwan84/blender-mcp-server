import { toMCPError } from '../utils/errors.js';

/**
 * Convert any thrown value into the MCP tool-call error envelope:
 *   { content: [{ type: 'text', text: '<json>' }], isError: true }
 *
 * The LLM sees `isError: true` and can recover. The text payload is JSON so
 * machines can parse it; humans reading transcripts still see something
 * legible.
 *
 * @param {unknown} err
 */
export const toMcpErrorResponse = (err) => {
  const mcp = toMCPError(err);
  const payload = {
    error: {
      code: mcp.code,
      message: mcp.message,
      retryable: mcp.retryable,
      data: mcp.data ?? null,
    },
  };
  return {
    content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }],
    isError: true,
  };
};

/**
 * Wrap a successful tool result into the MCP tool-call success envelope.
 * @param {unknown} result
 */
export const toMcpSuccessResponse = (result) => ({
  content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
});
