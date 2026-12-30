import asyncio
from uuid import uuid4
import pytest
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect
from src.main import app
from src.realtime.service import RealtimeHub


def test_events_socket_rejects_anonymous_connections() -> None:
    with TestClient(app) as client:
        with pytest.raises(WebSocketDisconnect) as error:
            with client.websocket_connect('/api/nutricion/events', headers={'origin': 'http://testserver'}):
                pass
        assert error.value.code == 1008


def test_invalidations_are_isolated_by_account():
    class Socket:
        def __init__(self): self.messages = []
        async def accept(self): pass
        async def send_json(self, value): self.messages.append(value)
    async def scenario():
        hub = RealtimeHub()
        owner, other = uuid4(), uuid4()
        first, second = Socket(), Socket()
        await hub.connect(first, owner)
        await hub.connect(second, other)
        await hub.publish_invalidation('meals', owner)
        assert first.messages == [{'type': 'invalidate', 'scope': 'meals'}]
        assert second.messages == []
    asyncio.run(scenario())
