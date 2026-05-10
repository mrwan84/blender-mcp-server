"""
Dispatcher: a single global registry mapping JSON-RPC method names to handler
callables. Handlers register themselves with @register("method.name").

Dispatcher.invoke(method, params) executes the handler synchronously on the
calling thread. The executor (which runs on Blender's main thread) is the only
place this should be invoked — handlers freely call bpy.* APIs.
"""

from typing import Callable, Dict, Any

from .errors import (
    BridgeError,
    NotImplementedHandlerError,
    ValidationError,
    BlenderRuntimeError,
)


class Dispatcher:
    def __init__(self) -> None:
        self._handlers: Dict[str, Callable[[dict], Any]] = {}

    def register(self, method: str):
        def decorator(fn: Callable[[dict], Any]) -> Callable[[dict], Any]:
            if method in self._handlers:
                raise RuntimeError(f"Duplicate handler: {method}")
            self._handlers[method] = fn
            return fn

        return decorator

    def invoke(self, method: str, params: Any) -> Any:
        fn = self._handlers.get(method)
        if not fn:
            raise NotImplementedHandlerError(f"Unknown method: {method}")
        if params is None:
            params = {}
        if not isinstance(params, dict):
            raise ValidationError("params must be an object")
        try:
            return fn(params)
        except BridgeError:
            # Preserve typed bridge errors (NotFoundError, SecurityError,
            # ValidationError, BlenderRuntimeError, NotImplementedHandlerError)
            # so each surfaces with its proper JSON-RPC code on the client.
            raise
        except Exception as exc:
            raise BlenderRuntimeError(f"{method}: {exc}", {"type": type(exc).__name__}) from exc

    def list(self) -> list[str]:
        return sorted(self._handlers.keys())


dispatcher = Dispatcher()
register = dispatcher.register
