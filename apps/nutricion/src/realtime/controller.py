import asyncio
import time
from uuid import UUID

from fastapi import APIRouter, HTTPException, WebSocket, WebSocketDisconnect
from starlette.concurrency import run_in_threadpool

from src.auth.access import access_identity
from src.database.core import SessionLocal
from src.realtime.service import realtime_hub
from src.settings import get_settings
from src.users.dependencies import user_for_email

router = APIRouter(tags=["realtime"])


def socket_account(websocket: WebSocket) -> tuple[UUID, int | None]:
    with SessionLocal() as db:
        identity = access_identity(websocket, db)
        return user_for_email(db, identity.email).id, identity.expires_at


@router.websocket("/events")
async def events(websocket: WebSocket) -> None:
    origin = websocket.headers.get("origin")
    host = websocket.headers.get("host")
    allowed = get_settings().backend_cors_origins
    if not origin or (origin not in allowed and origin not in {f"https://{host}", f"http://{host}"}):
        await websocket.close(code=1008)
        return
    try:
        user_id, expires_at = await run_in_threadpool(socket_account, websocket)
    except HTTPException:
        await websocket.close(code=1008)
        return

    timeout = expires_at - time.time() if expires_at is not None else None
    if timeout is not None and timeout <= 0:
        await websocket.close(code=1008)
        return
    await realtime_hub.connect(websocket, user_id)
    try:
        async with asyncio.timeout(timeout):
            while True:
                await websocket.receive_text()
    except TimeoutError:
        await websocket.close(code=1008)
    except WebSocketDisconnect:
        pass
    finally:
        realtime_hub.disconnect(websocket)
