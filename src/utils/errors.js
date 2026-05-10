/**
 * Typed error hierarchy used across the server. The `code` field maps onto
 * structured MCP error responses and JSON-RPC error codes used over the bridge.
 *
 * Convention:
 *   - retryable: hint for callers/middleware whether to retry the operation
 *   - statusCode: numeric code echoed back over the wire (JSON-RPC compatible)
 *   - data: optional structured payload safe for logging and client display
 */

/**
 * @typedef {(
 *   | 'VALIDATION_ERROR'
 *   | 'CONNECTION_ERROR'
 *   | 'TIMEOUT_ERROR'
 *   | 'RATE_LIMIT_ERROR'
 *   | 'SECURITY_ERROR'
 *   | 'BRIDGE_PROTOCOL_ERROR'
 *   | 'BLENDER_ERROR'
 *   | 'NOT_FOUND'
 *   | 'CONFLICT'
 *   | 'NOT_IMPLEMENTED'
 *   | 'INTERNAL_ERROR'
 * )} ErrorCode
 */

export class MCPError extends Error {
  /**
   * @param {{
   *   code: ErrorCode,
   *   message: string,
   *   statusCode?: number,
   *   retryable?: boolean,
   *   data?: Record<string, unknown>,
   *   cause?: unknown,
   * }} opts
   */
  constructor(opts) {
    super(opts.message);
    this.name = this.constructor.name;
    this.code = opts.code;
    this.statusCode = opts.statusCode ?? -32000;
    this.retryable = opts.retryable ?? false;
    this.data = opts.data;
    if (opts.cause !== undefined) {
      this.cause = opts.cause;
    }
  }

  toJSON() {
    return {
      name: this.name,
      code: this.code,
      message: this.message,
      statusCode: this.statusCode,
      retryable: this.retryable,
      data: this.data,
    };
  }
}

export class ValidationError extends MCPError {
  constructor(message, data, cause) {
    super({ code: 'VALIDATION_ERROR', message, statusCode: -32602, retryable: false, data, cause });
  }
}

export class ConnectionError extends MCPError {
  constructor(message, data, cause) {
    super({ code: 'CONNECTION_ERROR', message, statusCode: -32003, retryable: true, data, cause });
  }
}

export class TimeoutError extends MCPError {
  constructor(message, data) {
    super({ code: 'TIMEOUT_ERROR', message, statusCode: -32004, retryable: true, data });
  }
}

export class RateLimitError extends MCPError {
  constructor(message, data) {
    super({ code: 'RATE_LIMIT_ERROR', message, statusCode: -32005, retryable: true, data });
  }
}

export class SecurityError extends MCPError {
  constructor(message, data) {
    super({ code: 'SECURITY_ERROR', message, statusCode: -32006, retryable: false, data });
  }
}

export class BridgeProtocolError extends MCPError {
  constructor(message, data, cause) {
    super({
      code: 'BRIDGE_PROTOCOL_ERROR',
      message,
      statusCode: -32700,
      retryable: false,
      data,
      cause,
    });
  }
}

export class BlenderError extends MCPError {
  constructor(message, data) {
    super({ code: 'BLENDER_ERROR', message, statusCode: -32001, retryable: false, data });
  }
}

export class NotFoundError extends MCPError {
  constructor(message, data) {
    super({ code: 'NOT_FOUND', message, statusCode: -32007, retryable: false, data });
  }
}

export class NotImplementedError extends MCPError {
  constructor(message, data) {
    super({ code: 'NOT_IMPLEMENTED', message, statusCode: -32008, retryable: false, data });
  }
}

export class InternalError extends MCPError {
  constructor(message, data, cause) {
    super({ code: 'INTERNAL_ERROR', message, statusCode: -32603, retryable: false, data, cause });
  }
}

/**
 * Translate any thrown value into an MCPError. Preserves typed errors as-is and
 * wraps unknown errors in InternalError with the original value preserved as cause.
 */
export const toMCPError = (err) => {
  if (err instanceof MCPError) return err;
  if (err instanceof Error) {
    return new InternalError(err.message, { stack: err.stack }, err);
  }
  return new InternalError('Unknown error', { value: String(err) });
};
