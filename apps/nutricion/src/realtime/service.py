from uuid import UUID
from fastapi import WebSocket


class RealtimeHub:
    def __init__(self) -> None:
        self._connections: dict[WebSocket, UUID] = {}

    async def connect(self, websocket: WebSocket, user_id: UUID) -> None:
        await websocket.accept()
        self._connections[websocket] = user_id

    def disconnect(self, websocket: WebSocket) -> None:
        self._connections.pop(websocket, None)

    async def publish_invalidation(self, scope: str, user_id: UUID) -> None:
        for websocket, owner in list(self._connections.items()):
            if owner != user_id:
                continue
            try:
                await websocket.send_json({"type": "invalidate", "scope": scope})
            except (RuntimeError, OSError):
                self.disconnect(websocket)


realtime_hub = RealtimeHub()
