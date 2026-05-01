"""
Anka Trading Platform - Reports Router
Performance тайлан, P&L Calendar, Anka Score
"""
import logging
import calendar
from datetime import datetime, date
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select, and_, func
from sqlalchemy.ext.asyncio import AsyncSession

from database import get_db
from models import User, Trade
from auth import get_current_user

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/reports", tags=["reports"])


# ── GET /reports/performance ──────────────────────────

@router.get("/performance")
async def get_performance_report(
    start_date: Optional[str] = Query(None),
    end_date: Optional[str] = Query(None),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Бүрэн performance тайлан"""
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
            "largest_loss": 0, "max_drawdown": 0, "best_day": None,
            "worst_day": None, "by_symbol": [], "cumulative_pnl": [],
        }

    wins = [t for t in trades if t.profit > 0]
    losses = [t for t in trades if t.profit <= 0]

    total_win = sum(t.profit for t in wins) if wins else 0
    total_loss = abs(sum(t.profit for t in losses)) if losses else 0

    net_pnl = sum(t.profit for t in trades)
    win_rate = (len(wins) / len(trades) * 100) if trades else 0
    profit_factor = (total_win / total_loss) if total_loss > 0 else 999

    # Cumulative P&L
    cumulative_pnl = []
    cumulative = 0
    peak = 0
    max_dd = 0
    for t in trades:
        cumulative += t.profit
        if cumulative > peak:
            peak = cumulative
        dd = peak - cumulative
        if dd > max_dd:
            max_dd = dd
        cumulative_pnl.append({
            "date": t.close_time.isoformat() if t.close_time else None,
            "value": round(cumulative, 2),
        })

    # Daily P&L aggregation
    daily_pnls = {}
    for t in trades:
        if t.close_time:
            day = t.close_time.date().isoformat()
            daily_pnls[day] = daily_pnls.get(day, 0) + t.profit

    best_day = max(daily_pnls.items(), key=lambda x: x[1]) if daily_pnls else None
    worst_day = min(daily_pnls.items(), key=lambda x: x[1]) if daily_pnls else None

    # By Symbol breakdown
    by_symbol = {}
    for t in trades:
        if t.symbol not in by_symbol:
            by_symbol[t.symbol] = {"symbol": t.symbol, "trades": 0, "pnl": 0, "wins": 0, "losses": 0}
        by_symbol[t.symbol]["trades"] += 1
        by_symbol[t.symbol]["pnl"] += t.profit
        if t.profit > 0:
            by_symbol[t.symbol]["wins"] += 1
        else:
            by_symbol[t.symbol]["losses"] += 1

    for s in by_symbol.values():
        s["pnl"] = round(s["pnl"], 2)
        s["win_rate"] = round(s["wins"] / s["trades"] * 100, 1) if s["trades"] > 0 else 0

    return {
        "net_pnl": round(net_pnl, 2),
        "total_trades": len(trades),
        "winning_trades": len(wins),
        "losing_trades": len(losses),
        "win_rate": round(win_rate, 2),
        "profit_factor": round(profit_factor, 2),
        "avg_win": round(total_win / len(wins), 2) if wins else 0,
        "avg_loss": round(-total_loss / len(losses), 2) if losses else 0,
        "largest_win": round(max((t.profit for t in wins), default=0), 2),
        "largest_loss": round(min((t.profit for t in losses), default=0), 2),
        "max_drawdown": round(max_dd, 2),
        "best_day": {"date": best_day[0], "pnl": round(best_day[1], 2)} if best_day else None,
        "worst_day": {"date": worst_day[0], "pnl": round(worst_day[1], 2)} if worst_day else None,
        "by_symbol": sorted(by_symbol.values(), key=lambda x: x["pnl"], reverse=True),
        "cumulative_pnl": cumulative_pnl,
    }


# ── GET /reports/calendar ─────────────────────────────

@router.get("/calendar")
async def get_pnl_calendar(
    year: int = Query(...),
    month: int = Query(...),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """P&L Calendar — өдөр бүрийн ашиг/алдагдал"""
    _, days_in_month = calendar.monthrange(year, month)
    start = date(year, month, 1)
    end = date(year, month, days_in_month)

    result = await db.execute(
        select(Trade).where(
            and_(
                Trade.user_id == user.id,
                Trade.profit.isnot(None),
                Trade.close_time.isnot(None),
                func.date(Trade.close_time) >= start,
                func.date(Trade.close_time) <= end,
            )
        )
    )
    trades = result.scalars().all()

    # Өдрөөр бүлэглэх
    daily = {}
    for t in trades:
        day = t.close_time.date().isoformat()
        if day not in daily:
            daily[day] = {"date": day, "pnl": 0, "trade_count": 0, "wins": 0, "losses": 0}
        daily[day]["pnl"] += t.profit
        daily[day]["trade_count"] += 1
        if t.profit > 0:
            daily[day]["wins"] += 1
        else:
            daily[day]["losses"] += 1

    for d in daily.values():
        d["pnl"] = round(d["pnl"], 2)
        d["win_rate"] = round(d["wins"] / d["trade_count"] * 100, 1) if d["trade_count"] > 0 else 0

    # Сарын нийлбэр
    month_pnl = sum(d["pnl"] for d in daily.values())
    month_trades = sum(d["trade_count"] for d in daily.values())
    month_wins = sum(d["wins"] for d in daily.values())

    return {
        "days": sorted(daily.values(), key=lambda x: x["date"]),
        "summary": {
            "month": f"{year}-{month:02d}",
            "total_pnl": round(month_pnl, 2),
            "total_trades": month_trades,
            "trading_days": len(daily),
            "win_rate": round(month_wins / month_trades * 100, 1) if month_trades > 0 else 0,
        }
    }


# ── GET /reports/anka-score ───────────────────────────

@router.get("/anka-score")
async def get_anka_score(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Anka Score — 6 dimension radar chart
    Tradezella-ийн Zella Score-тэй ижил
    """
    result = await db.execute(
        select(Trade).where(
            and_(Trade.user_id == user.id, Trade.profit.isnot(None))
        ).order_by(Trade.close_time.asc())
    )
    trades = result.scalars().all()

    if not trades or len(trades) < 5:
        return {
            "overall": 0,
            "dimensions": [
                {"name": "Win %", "score": 0, "value": 0},
                {"name": "Consistency", "score": 0, "value": 0},
                {"name": "Profit Factor", "score": 0, "value": 0},
                {"name": "Max Drawdown", "score": 0, "value": 0},
                {"name": "Avg Win/Loss", "score": 0, "value": 0},
                {"name": "Recovery", "score": 0, "value": 0},
            ],
            "total_trades": len(trades),
            "message": "Хамгийн багадаа 5 trade шаардлагатай" if len(trades) < 5 else None,
        }

    wins = [t for t in trades if t.profit > 0]
    losses = [t for t in trades if t.profit <= 0]

    # 1. Win Rate Score (0-100)
    win_rate = len(wins) / len(trades) * 100
    # 40% = 0 оноо, 60% = 50 оноо, 80% = 100 оноо
    win_score = max(0, min(100, (win_rate - 40) / 40 * 100))

    # 2. Consistency Score (daily P&L std dev based)
    daily_pnls = {}
    for t in trades:
        if t.close_time:
            day = t.close_time.date().isoformat()
            daily_pnls[day] = daily_pnls.get(day, 0) + t.profit

    if len(daily_pnls) > 1:
        values = list(daily_pnls.values())
        mean = sum(values) / len(values)
        std = (sum((v - mean) ** 2 for v in values) / len(values)) ** 0.5
        cv = std / (abs(mean) + 1)  # Coefficient of variation
        consistency_score = max(0, min(100, 100 - cv * 25))
    else:
        consistency_score = 50

    # 3. Profit Factor Score
    total_win = sum(t.profit for t in wins) if wins else 0
    total_loss = abs(sum(t.profit for t in losses)) if losses else 1
    profit_factor = total_win / total_loss if total_loss > 0 else 0
    # PF 0.5 = 0, PF 1.5 = 50, PF 3.0 = 100
    pf_score = max(0, min(100, (profit_factor - 0.5) / 2.5 * 100))

    # 4. Max Drawdown Score (inverse — бага DD = өндөр оноо)
    cumulative = 0
    peak = 0
    max_dd = 0
    for t in trades:
        cumulative += t.profit
        if cumulative > peak:
            peak = cumulative
        dd = peak - cumulative
        if dd > max_dd:
            max_dd = dd

    net_pnl = sum(t.profit for t in trades)
    # DD/Capital ratio
    total_volume = abs(net_pnl) + max_dd + 1
    dd_ratio = max_dd / total_volume
    dd_score = max(0, min(100, (1 - dd_ratio) * 100))

    # 5. Avg Win/Loss Ratio
    avg_win = (total_win / len(wins)) if wins else 0
    avg_loss_val = (total_loss / len(losses)) if losses else 1
    win_loss_ratio = avg_win / avg_loss_val if avg_loss_val > 0 else 0
    # Ratio 0.5 = 0, 1.5 = 50, 3.0 = 100
    wl_score = max(0, min(100, (win_loss_ratio - 0.5) / 2.5 * 100))

    # 6. Recovery Factor Score
    recovery = net_pnl / max_dd if max_dd > 0 else 0
    # RF 0 = 0, RF 2 = 50, RF 5 = 100
    recovery_score = max(0, min(100, recovery / 5 * 100))

    # Overall Score (weighted average)
    dimensions = [
        {"name": "Win %", "score": round(win_score, 1), "value": round(win_rate, 1)},
        {"name": "Consistency", "score": round(consistency_score, 1), "value": round(consistency_score, 1)},
        {"name": "Profit Factor", "score": round(pf_score, 1), "value": round(profit_factor, 2)},
        {"name": "Max Drawdown", "score": round(dd_score, 1), "value": round(max_dd, 2)},
        {"name": "Avg Win/Loss", "score": round(wl_score, 1), "value": round(win_loss_ratio, 2)},
        {"name": "Recovery", "score": round(recovery_score, 1), "value": round(recovery, 2)},
    ]

    # Жингүүд: Win% 20%, Consistency 20%, PF 20%, DD 15%, WL 15%, Recovery 10%
    weights = [0.20, 0.20, 0.20, 0.15, 0.15, 0.10]
    overall = sum(d["score"] * w for d, w in zip(dimensions, weights))

    return {
        "overall": round(overall, 1),
        "dimensions": dimensions,
        "total_trades": len(trades),
    }
