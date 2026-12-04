"""In-process pub/sub for WebSocket clients.

Channels: "live" (home page list) and "match:<id>" (one match page)."""

from __future__ import annotations

from collections import defaultdict

from fastapi import WebSocket


class Hub:
    def __init__(self) -> None:
        self.channels: dict[str, set[WebSocket]] = defaultdict(set)

    async def connect(self, ws: WebSocket, channel: str) -> None:
        await ws.accept()
        self.channels[channel].add(ws)

    def disconnect(self, ws: WebSocket, channel: str) -> None:
        self.channels[channel].discard(ws)

    async def publish(self, channel: str, message: dict) -> None:
        for ws in list(self.channels.get(channel, ())):
            try:
                await ws.send_json(message)
            except Exception:
                self.channels[channel].discard(ws)

    async def publish_updates(self, payloads: list[dict]) -> None:
        """payloads from jobs: {"match": summary, "events": [new events]}"""
        for p in payloads:
            msg = {"type": "match_update", **p}
            await self.publish(f"match:{p['match']['id']}", msg)
            await self.publish("live", msg)


hub = Hub()
