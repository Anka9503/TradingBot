"""
Anka Trading Platform - Journal Router
Өдрийн арилжааны тэмдэглэл (Daily Journal)
"""
import logging
from datetime import datetime, date
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import select, and_, func, extract
from sqlalchemy.ext.asyncio import AsyncSession

from database import get_db
from models import User, Trade, DailyJournal
from auth import get_current_user

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/journal", tags=["journal"])


# ── Pydantic Schemas ──────────────────────────────────

class JournalUpdate(BaseModel):
    pre_market_notes: Optional[str] = None
    post_market_notes: Optional[str] = None
    mood: Optional[int] = None  # 1-5
    lessons_learned: Optional[str] = None
    rating: Optional[int] = None  # 1-5


# ── GET /journal/daily ────────────────────────────────

@router.get("/daily")
async def get_daily_journal(
    date_str: str = Query(..., alias="date"),  # YYYY-MM-DD
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Тухайн өдрийн journal авах (байхгүй бол шинээр үүсгэнэ)"""
    try:
        target_date = datetime.strptime(date_str, "%Y-%m-%d").date()
    except ValueError:
        raise HTTPException(status_code=400, detail="Огноо буруу форматтай. YYYY-MM-DD хэлбэрээр оруулна уу")

    # Journal хайх
    result = await db.execute(
        select(DailyJournal).where(
            and_(DailyJournal.user_id == user.id, DailyJournal.date == target_date)
        )
    )
    journal = result.scalar_one_or_none()

    # Байхгүй бол шинээр үүсгэх
    if not journal:
        journal = DailyJournal(
            user_id=user.id,
            date=target_date,
        )
        db.add(journal)
        await db.commit()
        await db.refresh(journal)

    # Тухайн өдрийн trade-ууд
    trades_result = await db.execute(
        select(Trade).where(
            and_(
                Trade.user_id == user.id,
                Trade.close_time.isnot(None),
                func.date(Trade.close_time) == target_date
            )
        ).order_by(Trade.close_time.asc())
    )
    trades = trades_result.scalars().all()

    # Trade stats
    trade_pnl = sum(t.profit or 0 for t in trades)
    wins = sum(1 for t in trades if t.profit and t.profit > 0)
    losses = sum(1 for t in trades if t.profit and t.profit <= 0)

    return {
        "journal": journal.to_dict(),
        "trades": [t.to_dict() for t in trades],
        "day_stats": {
            "trade_count": len(trades),
            "pnl": round(trade_pnl, 2),
            "wins": wins,
            "losses": losses,
            "win_rate": round(wins / len(trades) * 100, 1) if trades else 0,
        }
    }


# ── PUT /journal/daily/{id} ──────────────────────────

@router.put("/daily/{journal_id}")
async def update_daily_journal(
    journal_id: int,
    req: JournalUpdate,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Journal тэмдэглэл шинэчлэх"""
    result = await db.execute(
        select(DailyJournal).where(
            and_(DailyJournal.id == journal_id, DailyJournal.user_id == user.id)
        )
    )
    journal = result.scalar_one_or_none()
    if not journal:
        raise HTTPException(status_code=404, detail="Journal олдсонгүй")

    # Mood/Rating validation
    if req.mood is not None and (req.mood < 1 or req.mood > 5):
        raise HTTPException(status_code=400, detail="Mood 1-5 хооронд байх ёстой")
    if req.rating is not None and (req.rating < 1 or req.rating > 5):
        raise HTTPException(status_code=400, detail="Rating 1-5 хооронд байх ёстой")

    # Update fields
    if req.pre_market_notes is not None:
        journal.pre_market_notes = req.pre_market_notes
    if req.post_market_notes is not None:
        journal.post_market_notes = req.post_market_notes
    if req.mood is not None:
        journal.mood = req.mood
    if req.lessons_learned is not None:
        journal.lessons_learned = req.lessons_learned
    if req.rating is not None:
        journal.rating = req.rating

    journal.updated_at = datetime.utcnow()
    await db.commit()
    await db.refresh(journal)

    return {"success": True, "journal": journal.to_dict()}


# ── GET /journal/days ─────────────────────────────────

@router.get("/days")
async def get_journal_days(
    month: str = Query(...),  # YYYY-MM
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Сарын journal бүхий өдрүүд (calendar view-д)"""
    try:
        year, mon = month.split("-")
        year, mon = int(year), int(mon)
    except (ValueError, AttributeError):
        raise HTTPException(status_code=400, detail="Сар буруу форматтай. YYYY-MM хэлбэрээр оруулна уу")

    # Тухайн сарын бүх journal
    journals_result = await db.execute(
        select(DailyJournal).where(
            and_(
                DailyJournal.user_id == user.id,
                extract('year', DailyJournal.date) == year,
                extract('month', DailyJournal.date) == mon,
            )
        )
    )
    journals = {j.date.isoformat(): j for j in journals_result.scalars().all()}

    # Тухайн сарын бүх trade-ийн daily stats
    import calendar
    _, days_in_month = calendar.monthrange(year, mon)

    start_date = date(year, mon, 1)
    end_date = date(year, mon, days_in_month)

    trades_result = await db.execute(
        select(Trade).where(
            and_(
                Trade.user_id == user.id,
                Trade.close_time.isnot(None),
                func.date(Trade.close_time) >= start_date,
                func.date(Trade.close_time) <= end_date,
            )
        )
    )
    trades = trades_result.scalars().all()

    # Өдрөөр бүлэглэх
    daily_trades = {}
    for t in trades:
        day_key = t.close_time.date().isoformat()
        if day_key not in daily_trades:
            daily_trades[day_key] = {"count": 0, "pnl": 0}
        daily_trades[day_key]["count"] += 1
        daily_trades[day_key]["pnl"] += (t.profit or 0)

    # Өдрүүдийг нэгтгэх
    result_days = []
    for day_num in range(1, days_in_month + 1):
        d = date(year, mon, day_num)
        day_key = d.isoformat()
        journal = journals.get(day_key)
        trade_info = daily_trades.get(day_key, {"count": 0, "pnl": 0})

        # Зөвхөн journal эсвэл trade байгаа өдрүүдийг буцаах
        if journal or trade_info["count"] > 0:
            result_days.append({
                "date": day_key,
                "has_journal": journal is not None,
                "has_notes": bool(journal and (journal.pre_market_notes or journal.post_market_notes)),
                "trade_count": trade_info["count"],
                "pnl": round(trade_info["pnl"], 2),
                "mood": journal.mood if journal else None,
            })

    return result_days
