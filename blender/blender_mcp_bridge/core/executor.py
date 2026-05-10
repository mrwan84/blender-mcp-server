"""
Main-thread executor.

The WebSocket server (running on a background asyncio thread) submits jobs
into `_queue`, each carrying its own `concurrent.futures.Future`. A
`bpy.app.timers` callback in the main thread drains the queue, invokes the
dispatcher (which calls bpy.*), and resolves the Future. The asyncio loop
awaits the Future via `asyncio.wrap_future(...)`.

This module is the only point where Blender's main-thread invariant is
honored — every other module must hand work to `submit()`.
"""

from concurrent.futures import Future
from queue import Empty, SimpleQueue
from typing import Any

_queue: SimpleQueue = SimpleQueue()
"""Inbound job queue. Each item: (method, params, future)."""


def submit(method: str, params: Any) -> Future:
    """Enqueue a job to be processed on Blender's main thread.

    Returns a Future the caller can await/wrap_future for.
    """
    fut: Future = Future()
    _queue.put((method, params, fut))
    return fut


def drain(dispatcher) -> None:
    """Drain up to `MAX_PER_TICK` jobs from the queue and dispatch them.

    Called by the bpy.app.timers callback every ~10ms. Bounded per tick so a
    flood of work can't freeze the UI.
    """
    MAX_PER_TICK = 32
    for _ in range(MAX_PER_TICK):
        try:
            method, params, fut = _queue.get_nowait()
        except Empty:
            return
        if fut.cancelled():
            continue
        try:
            result = dispatcher.invoke(method, params)
            fut.set_result(result)
        except Exception as exc:
            fut.set_exception(exc)
