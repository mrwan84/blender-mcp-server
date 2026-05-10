"""Domain error types for the Blender bridge."""


class BridgeError(Exception):
    """Generic bridge error. Subclasses pick a JSON-RPC-compatible code."""

    code = -32000

    def __init__(self, message: str, data: dict | None = None):
        super().__init__(message)
        self.message = message
        self.data = data or {}


class ValidationError(BridgeError):
    code = -32602


class NotFoundError(BridgeError):
    code = -32007


class SecurityError(BridgeError):
    code = -32006


class BlenderRuntimeError(BridgeError):
    """Wraps any exception raised inside a bpy operator/handler.

    Mapped to JSON-RPC code -32001 (BLENDER_ERROR) on the client side.
    """

    code = -32001


class NotImplementedHandlerError(BridgeError):
    code = -32008
