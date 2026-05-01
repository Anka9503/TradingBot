"""
Anka Trading Platform - Trades Router
Trade импорт (MetaAPI), CRUD, статистик
"""
import os
import logging
from datetime import datetime, timedelta, date
from typing import Optional, List
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import select, func, case, and_, extract
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from database import get_db
from models import User, MT5Credentials, Trade, TradeNote
from auth import get_current_user

DEFAULT_META_API_TOKEN = os.getenv("META_API_TOKEN", "")

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/trades", tags=["trades"])


# ── Pydantic Schemas ──────────────────────────────────

class TradeImportRequest(BaseModel):
    start_date: Optional[str] = None  # YYYY-MM-DD
    end_date: Optional[str] = None    # YYYY-MM-DD

class TradeUpdateNotes(BaseModel):
    notes: str

class TradeUpdateTags(BaseModel):
    tags: List[str]

class TradeNoteCreate(BaseModel):
    content: str


# ── POST /trades/import ──────────────────────────────

@router.post("/import")
async def import_trades(
    req: TradeImportRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """MetaAPI-аас MT5 trade history татаж DB-д хадгалах"""
    # Хэрэглэгчийн MT5 credentials шалгах
    result = await db.execute(
        select(MT5Credentials).where(MT5Credentials.user_id == user.id)
    )
    creds = result.scalar_one_or_none()
    if not creds or not creds.meta_api_account_id:
        raise HTTPException(status_code=400, detail="MT5 тохиргоо хийгдээгүй байна")

    try:
        from metaapi_cloud_sdk import MetaApi

        # Огноо тодорхойлох
        end_dt = datetime.utcnow()
        if req.end_date:
            end_dt = datetime.strptime(req.end_date, "%Y-%m-%d").replace(hour=23, minute=59, second=59)

        start_dt = end_dt - timedelta(days=90)  # Default: 90 өдөр
        if req.start_date:
            start_dt = datetime.strptime(req.start_date, "%Y-%m-%d")

        logger.info(f"[Trade Import] User {user.id}: {start_dt} -> {end_dt}")

        # MetaAPI холболт - credentials эсвэл default token
        token = creds.meta_api_token or DEFAULT_META_API_TOKEN
        meta_api = MetaApi(token)
        account = await meta_api.metatrader_account_api.get_account(creds.meta_api_account_id)

        if account.state != 'DEPLOYED':
            await account.deploy()
        await account.wait_connected(timeout_in_seconds=60)

        connection = account.get_rpc_connection()
        await connection.connect()
        await connection.wait_synchronized(timeout_in_seconds=60)

        # Deal history татах
        deals = await connection.get_deals_by_time_range(start_dt, end_dt)
        logger.info(f"[Trade Import] Нийт {len(deals)} deal олдлоо")

        # Position-уудыг match хийх (entry + exit)
        positions = {}  # position_id -> {entry_deal, exit_deal}

        for deal in deals:
            deal_type = deal.get('type', '')
            # Зөвхөн BUY/SELL deal авах
            if deal_type not in ('DEAL_TYPE_BUY', 'DEAL_TYPE_SELL'):
                continue

            position_id = deal.get('positionId', '')
            entry_type = deal.get('entryType', '')

            if position_id not in positions:
                positions[position_id] = {'entry': None, 'exit': None}

            if entry_type == 'DEAL_ENTRY_IN':
                positions[position_id]['entry'] = deal
            elif entry_type == 'DEAL_ENTRY_OUT':
                positions[position_id]['exit'] = deal
            else:
                # entryType тодорхойгүй бол profit-оор шийдэх
                if deal.get('profit', 0) != 0:
                    positions[position_id]['exit'] = deal
                else:
                    positions[position_id]['entry'] = deal

        imported_count = 0
        skipped_count = 0

        for pos_id, pos_data in positions.items():
            entry = pos_data.get('entry')
            exit_deal = pos_data.get('exit')

            if not entry and not exit_deal:
                continue

            # Deal ID-аар давхардал шалгах
            deal_id = f"pos_{pos_id}"
            if exit_deal:
                deal_id = str(exit_deal.get('id', deal_id))
            elif entry:
                deal_id = str(entry.get('id', deal_id))

            existing = await db.execute(
                select(Trade).where(
                    and_(Trade.user_id == user.id, Trade.mt5_deal_id == deal_id)
                )
            )
            if existing.scalar_one_or_none():
                skipped_count += 1
                continue

            # Trade бүртгэл үүсгэх
            trade_type = "BUY"
            if entry:
                trade_type = "BUY" if entry.get('type') == 'DEAL_TYPE_BUY' else "SELL"
            elif exit_deal:
                # Exit deal-ийн type нь entry-ийн эсрэг байна
                trade_type = "SELL" if exit_deal.get('type') == 'DEAL_TYPE_BUY' else "BUY"

            profit = None
            if exit_deal:
                profit = exit_deal.get('profit', 0) + exit_deal.get('swap', 0) + exit_deal.get('commission', 0)

            # Status тодорхойлох
            status = "open"
            if exit_deal:
                status = "win" if (exit_deal.get('profit', 0) > 0) else "loss"

            symbol = (entry or exit_deal).get('symbol', 'UNKNOWN')
            volume = (entry or exit_deal).get('volume', 0.01)

            open_time = None
            if entry and entry.get('time'):
                open_time = datetime.fromisoformat(entry['time'].replace('Z', '+00:00')) if isinstance(entry['time'], str) else entry['time']

            close_time = None
            if exit_deal and exit_deal.get('time'):
                close_time = datetime.fromisoformat(exit_deal['time'].replace('Z', '+00:00')) if isinstance(exit_deal['time'], str) else exit_deal['time']

            new_trade = Trade(
                user_id=user.id,
                symbol=symbol,
                type=trade_type,
                volume=volume,
                open_price=entry.get('price') if entry else None,
                close_price=exit_deal.get('price') if exit_deal else None,
                open_time=open_time,
                close_time=close_time,
                profit=profit,
                swap=exit_deal.get('swap', 0) if exit_deal else 0,
                commission=exit_deal.get('commission', 0) if exit_deal else 0,
                status=status,
                mt5_deal_id=deal_id,
                imported_from="mt5",
            )
            db.add(new_trade)
            imported_count += 1

        await db.commit()
        logger.info(f"[Trade Import] Imported: {imported_count}, Skipped: {skipped_count}")

        return {
            "success": True,
            "imported": imported_count,
            "skipped": skipped_count,
            "total_deals": len(deals),
        }

    except Exception as e:
        error_msg = str(e)
        logger.error(f"[Trade Import] Error: {error_msg}")

        if "top up" in error_msg.lower() or "402" in error_msg:
            raise HTTPException(status_code=402, detail="MetaAPI данс цэнэглэх шаардлагатай")
        if "authenticate" in error_msg.lower():
            raise HTTPException(status_code=400, detail="MT5 нэвтрэлт амжилтгүй")
        if "timeout" in error_msg.lower():
            raise HTTPException(status_code=408, detail="MetaAPI холболт удаж байна")

        raise HTTPException(status_code=500, detail=f"Импорт алдаа: {error_msg}")


# ── GET /trades/ ──────────────────────────────────────

@router.get("/")
async def list_trades(
    start_date: Optional[str] = Query(None),
    end_date: Optional[str] = Query(None),
    symbol: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    page: int = Query(1, ge=1),
    limit: int = Query(50, ge=1, le=200),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Хэрэглэгчийн trade жагсаалт (filter, pagination)"""
    query = select(Trade).where(Trade.user_id == user.id)

    if start_date:
        query = query.where(Trade.close_time >= datetime.strptime(start_date, "%Y-%m-%d"))
    if end_date:
        query = query.where(Trade.close_time <= datetime.strptime(end_date, "%Y-%m-%d").replace(hour=23, minute=59))
    if symbol:
        query = query.where(Trade.symbol == symbol.upper())
    if status:
        query = query.where(Trade.status == status)

    # Count total
    count_query = select(func.count()).select_from(query.subquery())
    total_result = await db.execute(count_query)
    total = total_result.scalar() or 0

    # Paginate
    query = query.order_by(Trade.close_time.desc().nullsfirst()).offset((page - 1) * limit).limit(limit)
    query = query.options(selectinload(Trade.trade_notes))
    result = await db.execute(query)
    trades = result.scalars().all()

    return {
        "trades": [t.to_dict() for t in trades],
        "total": total,
        "page": page,
        "limit": limit,
    }


# ── GET /trades/{id} ─────────────────────────────────

@router.get("/{trade_id}")
async def get_trade(
    trade_id: int,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Нэг trade-ийн дэлгэрэнгүй"""
    result = await db.execute(
        select(Trade)
        .where(and_(Trade.id == trade_id, Trade.user_id == user.id))
        .options(selectinload(Trade.trade_notes))
    )
    trade = result.scalar_one_or_none()
    if not trade:
        raise HTTPException(status_code=404, detail="Trade олдсонгүй")
    return trade.to_dict()


# ── PUT /trades/{id}/notes ────────────────────────────

@router.put("/{trade_id}/notes")
async def update_trade_notes(
    trade_id: int,
    req: TradeUpdateNotes,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Trade-д тэмдэглэл нэмэх/шинэчлэх"""
    result = await db.execute(
        select(Trade).where(and_(Trade.id == trade_id, Trade.user_id == user.id))
    )
    trade = result.scalar_one_or_none()
    if not trade:
        raise HTTPException(status_code=404, detail="Trade олдсонгүй")

    trade.notes = req.notes
    await db.commit()
    return {"success": True, "notes": trade.notes}


# ── PUT /trades/{id}/tags ─────────────────────────────

@router.put("/{trade_id}/tags")
async def update_trade_tags(
    trade_id: int,
    req: TradeUpdateTags,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Trade-д tag нэмэх/шинэчлэх"""
    result = await db.execute(
        select(Trade).where(and_(Trade.id == trade_id, Trade.user_id == user.id))
    )
    trade = result.scalar_one_or_none()
    if not trade:
        raise HTTPException(status_code=404, detail="Trade олдсонгүй")

    trade.tags = req.tags
    await db.commit()
    return {"success": True, "tags": trade.tags}


# ── POST /trades/{id}/note ────────────────────────────

@router.post("/{trade_id}/note")
async def add_trade_note(
    trade_id: int,
    req: TradeNoteCreate,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Trade-д шинэ тэмдэглэл нэмэх"""
    result = await db.execute(
        select(Trade).where(and_(Trade.id == trade_id, Trade.user_id == user.id))
    )
    trade = result.scalar_one_or_none()
    if not trade:
        raise HTTPException(status_code=404, detail="Trade олдсонгүй")

    note = TradeNote(
        trade_id=trade_id,
        user_id=user.id,
        content=req.content,
    )
    db.add(note)
    await db.commit()
    return {"success": True, "note": note.to_dict()}


# ── GET /trades/stats ─────────────────────────────────

@router.get("/stats/overview")
async def get_trade_stats(
    start_date: Optional[str] = Query(None),
    end_date: Optional[str] = Query(None),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Арилжааны бүх статистик"""
    query = select(Trade).where(
        and_(Trade.user_id == user.id, Trade.profit.isnot(None))
    )

    if start_date:
        query = query.where(Trade.close_time >= datetime.strptime(start_date, "%Y-%m-%d"))
    if end_date:
        query = query.where(Trade.close_time <= datetime.strptime(end_date, "%Y-%m-%d").replace(hour=23, minute=59))

    result = await db.execute(query.order_by(Trade.close_time.asc()))
    trades = result.scalars().all()

    if not trades:
        return {
            "net_pnl": 0, "total_trades": 0, "winning_trades": 0,
            "losing_trades": 0, "win_rate": 0, "profit_factor": 0,
            "avg_win": 0, "avg_loss": 0, "largest_win": 0,
            "largest_loss": 0, "max_drawdown": 0, "recovery_factor": 0,
            "consistency_score": 0, "avg_holding_time_minutes": 0,
        }

    wins = [t for t in trades if t.profit and t.profit > 0]
    losses = [t for t in trades if t.profit and t.profit <= 0]

    total_win_profit = sum(t.profit for t in wins) if wins else 0
    total_loss_profit = abs(sum(t.profit for t in losses)) if losses else 0

    net_pnl = sum(t.profit for t in trades if t.profit)
    win_rate = (len(wins) / len(trades) * 100) if trades else 0
    profit_factor = (total_win_profit / total_loss_profit) if total_loss_profit > 0 else float('inf') if total_win_profit > 0 else 0
    avg_win = (total_win_profit / len(wins)) if wins else 0
    avg_loss = -(total_loss_profit / len(losses)) if losses else 0

    # Max Drawdown тооцоолол
    cumulative = 0
    peak = 0
    max_dd = 0
    for t in trades:
        cumulative += (t.profit or 0)
        if cumulative > peak:
            peak = cumulative
        dd = peak - cumulative
        if dd > max_dd:
            max_dd = dd

    recovery_factor = (net_pnl / max_dd) if max_dd > 0 else 0

    # Consistency Score (daily P&L std dev)
    daily_pnls = {}
    for t in trades:
        if t.close_time:
            day_key = t.close_time.date().isoformat()
            daily_pnls[day_key] = daily_pnls.get(day_key, 0) + (t.profit or 0)

    if len(daily_pnls) > 1:
        values = list(daily_pnls.values())
        mean_pnl = sum(values) / len(values)
        variance = sum((v - mean_pnl) ** 2 for v in values) / len(values)
        std_dev = variance ** 0.5
        # Consistency: бага std dev = сайн
        consistency_score = max(0, min(100, 100 - (std_dev / (abs(mean_pnl) + 1)) * 20))
    else:
        consistency_score = 50

    # Avg holding time
    holding_times = []
    for t in trades:
        if t.open_time and t.close_time:
            delta = (t.close_time - t.open_time).total_seconds() / 60
            if delta > 0:
                holding_times.append(delta)
    avg_holding = (sum(holding_times) / len(holding_times)) if holding_times else 0

    return {
        "net_pnl": round(net_pnl, 2),
        "total_trades": len(trades),
        "winning_trades": len(wins),
        "losing_trades": len(losses),
        "win_rate": round(win_rate, 2),
        "profit_factor": round(profit_factor, 2) if profit_factor != float('inf') else 999,
        "avg_win": round(avg_win, 2),
        "avg_loss": round(avg_loss, 2),
        "largest_win": round(max((t.profit for t in wins), default=0), 2),
        "largest_loss": round(min((t.profit for t in losses), default=0), 2),
        "max_drawdown": round(max_dd, 2),
        "recovery_factor": round(recovery_factor, 2),
        "consistency_score": round(consistency_score, 1),
        "avg_holding_time_minutes": round(avg_holding, 1),
    }


# ── GET /trades/stats/daily ──────────────────────────

@router.get("/stats/daily")
async def get_daily_stats(
    start_date: Optional[str] = Query(None),
    end_date: Optional[str] = Query(None),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Өдөр бүрийн P&L статистик (calendar-д ашиглана)"""
    query = select(Trade).where(
        and_(Trade.user_id == user.id, Trade.profit.isnot(None), Trade.close_time.isnot(None))
    )

    if start_date:
        query = query.where(Trade.close_time >= datetime.strptime(start_date, "%Y-%m-%d"))
    if end_date:
        query = query.where(Trade.close_time <= datetime.strptime(end_date, "%Y-%m-%d").replace(hour=23, minute=59))

    result = await db.execute(query.order_by(Trade.close_time.asc()))
    trades = result.scalars().all()

    # Өдрөөр бүлэглэх
    daily = {}
    for t in trades:
        day_key = t.close_time.date().isoformat()
        if day_key not in daily:
            daily[day_key] = {"date": day_key, "pnl": 0, "trade_count": 0, "wins": 0, "losses": 0}
        daily[day_key]["pnl"] += (t.profit or 0)
        daily[day_key]["trade_count"] += 1
        if t.profit and t.profit > 0:
            daily[day_key]["wins"] += 1
        else:
            daily[day_key]["losses"] += 1

    # Round P&L values
    for d in daily.values():
        d["pnl"] = round(d["pnl"], 2)

    return sorted(daily.values(), key=lambda x: x["date"])
