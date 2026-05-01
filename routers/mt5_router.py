"""
Anka Trading - MT5 Account Router

Серверийн .env дээрх DEFAULT MetaAPI token ашиглана.
Хэрэглэгч зөвхөн MT5 login/password/server оруулна.
MetaAPI холболтыг background task-аар хийнэ → хэрэглэгч хүлээхгүй.
Холбогдсны дараа автомат trade import хийнэ.
"""
import os
import asyncio
import logging
from datetime import datetime, timedelta
from fastapi import APIRouter, Depends, HTTPException, BackgroundTasks
from pydantic import BaseModel
from sqlalchemy import select, and_
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from database import get_db, async_session
from models import User, MT5Credentials, Trade
from auth import get_current_user

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/mt5", tags=["mt5"])

# .env-ээс default MetaAPI token авах
DEFAULT_META_API_TOKEN = os.getenv("META_API_TOKEN", "")


class MT5SetupRequest(BaseModel):
    login: str
    password: str
    server: str
    platform: str = "mt5"
    meta_api_token: str = ""  # Заавал биш - хоосон бол .env-ийн token ашиглана
    meta_api_account_id: str = ""  # Байгаа account ID (шинэ үүсгэхгүй)


class MT5StatusResponse(BaseModel):
    configured: bool
    is_connected: bool
    login: str = ""
    server_name: str = ""


# ── Background task: MetaAPI account үүсгэж холбох ──────────
async def _connect_mt5_background(user_id: int, creds_id: int, token: str, login: str, password: str, server: str, platform: str, provided_account_id: str):
    """Background-д MetaAPI account үүсгэж deploy хийнэ."""
    try:
        from metaapi_cloud_sdk import MetaApi

        meta_api = MetaApi(token)
        logger.info(f"[BG User {user_id}] Starting MetaAPI connection...")

        new_account_id = None

        # DB-д байгаа account_id шалгах
        async with async_session() as db:
            result = await db.execute(
                select(MT5Credentials).where(MT5Credentials.id == creds_id)
            )
            creds = result.scalar_one_or_none()
            if not creds:
                logger.error(f"[BG User {user_id}] Credentials not found")
                return
            existing_account_id = creds.meta_api_account_id if creds.meta_api_account_id else ""

        # 1) Provided account ID
        if provided_account_id:
            new_account_id = provided_account_id

        # 2) Existing account → update
        elif existing_account_id:
            try:
                account = await meta_api.metatrader_account_api.get_account(existing_account_id)
                if account.state == 'DEPLOYED':
                    await account.undeploy()
                    await account.wait_undeployed(timeout_in_seconds=30)
                await account.update({
                    "login": login, "password": password,
                    "server": server, "platform": platform,
                })
                new_account_id = existing_account_id
                logger.info(f"[BG User {user_id}] Updated account {existing_account_id}")
            except Exception as e:
                logger.warning(f"[BG User {user_id}] Update failed: {e}")

        # 3) Create new account
        if not new_account_id:
            account = await meta_api.metatrader_account_api.create_account({
                "name": f"AnkaBot-{login}",
                "type": "cloud",
                "login": login, "password": password,
                "server": server, "platform": platform,
                "magic": 0,
            })
            new_account_id = account.id
            logger.info(f"[BG User {user_id}] Created account: {new_account_id}")

        # Deploy & connect
        account = await meta_api.metatrader_account_api.get_account(new_account_id)
        if account.state != 'DEPLOYED':
            await account.deploy()

        connection_ok = False
        try:
            await account.wait_connected(timeout_in_seconds=60)
            connection_ok = True
            logger.info(f"[BG User {user_id}] ✅ MT5 connected!")
        except Exception as e:
            logger.warning(f"[BG User {user_id}] Connect wait: {e}")

        # DB update
        async with async_session() as db:
            result = await db.execute(
                select(MT5Credentials).where(MT5Credentials.id == creds_id)
            )
            creds = result.scalar_one_or_none()
            if creds:
                creds.meta_api_account_id = new_account_id
                creds.is_connected = connection_ok
                await db.commit()
                logger.info(f"[BG User {user_id}] Saved account_id={new_account_id}, connected={connection_ok}")

    except Exception as e:
        error_msg = str(e)
        logger.error(f"[BG User {user_id}] MT5 background error: {error_msg[:300]}")

        # Error-ийг DB-д хадгалах (is_connected=False)
        try:
            async with async_session() as db:
                result = await db.execute(
                    select(MT5Credentials).where(MT5Credentials.id == creds_id)
                )
                creds = result.scalar_one_or_none()
                if creds:
                    creds.is_connected = False
                    await db.commit()
        except Exception:
            pass


# ── POST /mt5/setup ──────────────────────────────────────────
@router.post("/setup")
async def setup_mt5(
    req: MT5SetupRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    MT5 холболт тохируулах.
    Credentials шууд хадгалаад, MetaAPI холболтыг background-д хийнэ.
    """
    if not req.login.strip() or not req.password.strip() or not req.server.strip():
        raise HTTPException(400, "Login, нууц үг, сервер бүгдийг оруулна уу")

    # Token resolve
    user_token = req.meta_api_token.strip() if req.meta_api_token else ""
    if not user_token:
        user_token = DEFAULT_META_API_TOKEN
    if not user_token:
        raise HTTPException(400, "MetaAPI token тохируулагдаагүй байна. Админтай холбогдоно уу.")

    provided_account_id = req.meta_api_account_id.strip() if req.meta_api_account_id else ""

    # DB-д шууд хадгалах (хүлээхгүй)
    result = await db.execute(
        select(MT5Credentials).where(MT5Credentials.user_id == current_user.id)
    )
    existing_creds = result.scalar_one_or_none()

    if existing_creds:
        existing_creds.meta_api_token = user_token
        existing_creds.server_name = req.server.strip()
        existing_creds.mt5_login = req.login.strip()
        existing_creds.is_connected = False  # Background-д update хийнэ
        creds_id = existing_creds.id
    else:
        new_creds = MT5Credentials(
            user_id=current_user.id,
            meta_api_token=user_token,
            meta_api_account_id="",  # Background-д update хийнэ
            server_name=req.server.strip(),
            mt5_login=req.login.strip(),
            is_connected=False,
        )
        db.add(new_creds)
        await db.flush()  # ID авах
        creds_id = new_creds.id

    await db.commit()
    logger.info(f"[User {current_user.id}] Credentials saved, starting background connection...")

    # Background task эхлүүлэх
    asyncio.create_task(
        _connect_mt5_background(
            user_id=current_user.id,
            creds_id=creds_id,
            token=user_token,
            login=req.login.strip(),
            password=req.password.strip(),
            server=req.server.strip(),
            platform=req.platform,
            provided_account_id=provided_account_id,
        )
    )

    # User data refresh
    result = await db.execute(
        select(User).options(selectinload(User.mt5_credentials)).where(User.id == current_user.id)
    )
    user = result.scalar_one()

    return {
        "status": "connected",
        "message": "MT5 мэдээлэл хадгалагдлаа. Холболт үүсгэж байна...",
        "user": user.to_dict(),
    }


@router.get("/status")
async def mt5_status(current_user: User = Depends(get_current_user)):
    creds = current_user.mt5_credentials
    if not creds:
        return {"configured": False, "is_connected": False}

    # Холбогдоогүй бол MetaAPI-аас шалгах (хурдан)
    if not creds.is_connected and creds.meta_api_account_id:
        try:
            from metaapi_cloud_sdk import MetaApi
            token = creds.meta_api_token or DEFAULT_META_API_TOKEN
            meta_api = MetaApi(token)
            account = await meta_api.metatrader_account_api.get_account(creds.meta_api_account_id)
            if account.connection_status == 'CONNECTED':
                # Background task дууссан, DB update
                async_db = async_session()
                async with async_db as db:
                    result = await db.execute(
                        select(MT5Credentials).where(MT5Credentials.id == creds.id)
                    )
                    c = result.scalar_one_or_none()
                    if c:
                        c.is_connected = True
                        await db.commit()
                return {
                    "configured": True,
                    "is_connected": True,
                    "login": creds.mt5_login or "",
                    "server_name": creds.server_name or "",
                }
        except Exception:
            pass

    return {
        "configured": True,
        "is_connected": creds.is_connected,
        "login": creds.mt5_login or "",
        "server_name": creds.server_name or "",
    }


@router.delete("/disconnect")
async def disconnect_mt5(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(MT5Credentials).where(MT5Credentials.user_id == current_user.id)
    )
    creds = result.scalar_one_or_none()

    if creds:
        if creds.meta_api_account_id and creds.meta_api_token:
            try:
                from metaapi_cloud_sdk import MetaApi
                token = creds.meta_api_token or DEFAULT_META_API_TOKEN
                meta_api = MetaApi(token)
                account = await meta_api.metatrader_account_api.get_account(creds.meta_api_account_id)
                await account.undeploy()
            except Exception as e:
                logger.warning(f"Undeploy error: {e}")

        await db.delete(creds)
        await db.commit()

    return {"status": "disconnected", "message": "MT5 салгагдлаа"}


@router.get("/account_data")
async def get_user_account_data(current_user: User = Depends(get_current_user)):
    """MT5 дансны мэдээлэл авна."""
    creds = current_user.mt5_credentials
    if not creds or not creds.meta_api_account_id:
        return {
            "account": {"equity": 0, "balance": 0, "margin": 0, "freeMargin": 0},
            "positions": [],
            "configured": bool(creds),
            "is_connected": False,
            "message": "MT5 холболт үүсгэж байна..." if creds else "",
        }

    # Холбогдоогүй бол MetaAPI дуудахгүй (timeout cascade үүсгэхгүй)
    if not creds.is_connected:
        return {
            "account": {"equity": 0, "balance": 0, "margin": 0, "freeMargin": 0},
            "positions": [],
            "configured": True,
            "is_connected": False,
            "message": "MT5 broker-тай холбогдож байна. Түр хүлээнэ үү...",
        }

    try:
        from metaapi_cloud_sdk import MetaApi

        # Token: credentials-д байгаа эсвэл default
        token = creds.meta_api_token or DEFAULT_META_API_TOKEN
        meta_api = MetaApi(token)
        account = await meta_api.metatrader_account_api.get_account(creds.meta_api_account_id)

        if account.state != 'DEPLOYED':
            await account.deploy()
            await account.wait_connected(timeout_in_seconds=30)

        connection = account.get_rpc_connection()
        await connection.connect()
        await connection.wait_synchronized(timeout_in_seconds=30)

        account_info = await connection.get_account_information()
        positions = await connection.get_positions()

        formatted_positions = []
        for pos in positions:
            formatted_positions.append({
                "id": pos.get("id", ""),
                "symbol": pos.get("symbol", ""),
                "type": pos.get("type", ""),
                "volume": pos.get("volume", 0),
                "openPrice": pos.get("openPrice", 0),
                "currentPrice": pos.get("currentPrice", 0),
                "unrealizedProfit": pos.get("unrealizedProfit", 0) or pos.get("profit", 0),
                "swap": pos.get("swap", 0),
                "commission": pos.get("commission", 0),
            })

        await connection.close()

        return {
            "account": {
                "balance": account_info.get("balance", 0),
                "equity": account_info.get("equity", 0),
                "margin": account_info.get("margin", 0),
                "freeMargin": account_info.get("freeMargin", 0),
                "unrealizedProfit": account_info.get("profit", 0),
                "leverage": account_info.get("leverage", 0),
                "currency": account_info.get("currency", "USD"),
            },
            "positions": formatted_positions,
            "configured": True,
            "is_connected": True,
            "login": creds.mt5_login,
            "server": creds.server_name,
        }

    except Exception as e:
        logger.error(f"[User {current_user.id}] Account data error: {str(e)[:200]}")
        return {
            "account": {"equity": 0, "balance": 0, "margin": 0, "freeMargin": 0},
            "positions": [],
            "configured": True,
            "is_connected": False,
            "error": str(e)[:100],
        }
