"""
Anka Trading Platform — Bot Router
Bot-ийн endpoint-ууд: status, account, positions, candles, logs, trades, signals
"""
import os
import json
import logging
from typing import Optional
from datetime import datetime
from fastapi import APIRouter, Request

logger = logging.getLogger(__name__)
router = APIRouter(tags=["bot"])

# Bot instance (dashboard_api-аас тохируулна)
_bot_instance = None


def set_bot(bot):
    global _bot_instance
    _bot_instance = bot


def get_bot():
    return _bot_instance


# ─── Endpoints ─────────────────────────────────────

@router.get("/health")
async def health_check():
    return {
        "status": "ok",
        "bot_connected": _bot_instance is not None and _bot_instance.is_running,
        "timestamp": datetime.now().isoformat()
    }


@router.get("/status")
async def get_status(symbol: Optional[str] = None):
    if not _bot_instance:
        return {"status": "starting", "message": "Bot not initialized", "is_running": False, "symbols": [], "last_signal": {"action": "WAIT", "confidence": 0}}

    target_symbol = symbol if symbol else (_bot_instance.symbols[0] if _bot_instance.symbols else "XAUUSD.s")
    return {
        "is_running": _bot_instance.is_running,
        "symbols": _bot_instance.symbols,
        "symbol": target_symbol,
        "last_signal": _bot_instance.last_signals.get(target_symbol, {"action": "WAIT", "confidence": 0}),
        "live_price": _bot_instance.live_prices.get(target_symbol, {}),
        "trade_mode": _bot_instance.trade_mode,
    }


@router.get("/account")
async def get_account():
    if not _bot_instance or not _bot_instance.account_data:
        return {"message": "No account data available", "equity": 0, "balance": 0}
    return _bot_instance.account_data


@router.get("/positions")
async def get_positions(symbol: Optional[str] = None):
    if not _bot_instance:
        return []
    if symbol:
        return _bot_instance.positions_data.get(symbol, [])
    all_pos = []
    for s_pos in _bot_instance.positions_data.values():
        all_pos.extend(s_pos)
    return all_pos


@router.get("/candles")
async def get_candles(symbol: Optional[str] = None):
    if not _bot_instance:
        return []
    target_symbol = symbol if symbol else (_bot_instance.symbols[0] if _bot_instance.symbols else "XAUUSD.s")
    candles_df = _bot_instance.latest_candles.get(target_symbol)
    if candles_df is None:
        return []
    try:
        df = candles_df.tail(50).copy()
        for col in df.columns:
            if df[col].dtype == 'datetime64[ns]' or df[col].dtype == 'datetime64[ns, UTC]':
                df[col] = df[col].astype(str)
        return df.to_dict('records')
    except Exception as e:
        logger.error(f"Candles API Error for {target_symbol}: {e}")
        return []


@router.get("/logs")
async def get_logs():
    if not _bot_instance:
        return []
    return _bot_instance.logs[-100:]


@router.get("/pending_signals")
async def get_pending_signals():
    if not _bot_instance:
        return {}
    return _bot_instance.pending_signals


@router.get("/dashboard_data")
async def get_dashboard_data(symbol: Optional[str] = None):
    """Нэгтгэсэн endpoint — Dashboard-ийн бүх өгөгдлийг нэг request-ээр."""
    if not _bot_instance:
        return {
            "status": {"status": "starting", "is_running": False, "symbols": [], "last_signal": {"action": "WAIT", "confidence": 0}},
            "account": {"equity": 0, "balance": 0},
            "positions": [],
            "candles": [],
            "logs": [],
            "pending_signals": {},
            "risk_guard": {"is_locked": False},
            "trade_mode": "MANUAL"
        }

    target_symbol = symbol if symbol else _bot_instance.symbols[0]

    # Candles
    candles = []
    candles_df = _bot_instance.latest_candles.get(target_symbol)
    if candles_df is not None:
        try:
            df = candles_df.tail(50).copy()
            for col in df.columns:
                if df[col].dtype == 'datetime64[ns]' or df[col].dtype == 'datetime64[ns, UTC]':
                    df[col] = df[col].astype(str)
            candles = df.to_dict('records')
        except Exception:
            pass

    # Positions
    positions = []
    if symbol:
        positions = _bot_instance.positions_data.get(target_symbol, [])
    else:
        for s_pos in _bot_instance.positions_data.values():
            positions.extend(s_pos)

    return {
        "status": {
            "is_running": _bot_instance.is_running,
            "symbols": _bot_instance.symbols,
            "symbol": target_symbol,
            "last_signal": _bot_instance.last_signals.get(target_symbol, {"action": "WAIT", "confidence": 0}),
            "live_price": _bot_instance.live_prices.get(target_symbol, {})
        },
        "account": _bot_instance.account_data or {"equity": 0, "balance": 0},
        "positions": positions,
        "candles": candles,
        "logs": _bot_instance.logs[-100:],
        "pending_signals": _bot_instance.pending_signals,
        "risk_guard": _bot_instance.risk_guard.get_status(),
        "trade_mode": _bot_instance.trade_mode
    }


# ─── Approve / Reject ────────────────────────────

@router.post("/approve/{symbol}")
async def approve_signal(symbol: str):
    if not _bot_instance:
        return {"success": False, "message": "Bot not running"}
    success = _bot_instance.approve_signal(symbol)
    if success:
        _log_decision("APPROVE", symbol, _bot_instance.last_signals.get(symbol, {}))
    return {"success": success}


@router.post("/reject/{symbol}")
async def reject_signal(symbol: str):
    if not _bot_instance:
        return {"success": False, "message": "Bot not running"}
    signal = _bot_instance.pending_signals.get(symbol, {})
    success = _bot_instance.reject_signal(symbol)
    if success:
        _log_decision("REJECT", symbol, signal)
    return {"success": success}


def _log_decision(decision: str, symbol: str, signal: dict):
    """Approval/Rejection шийдвэрийг audit log-д бичих."""
    log_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "audit_log.jsonl")
    entry = {
        "time": datetime.now().isoformat(),
        "decision": decision,
        "symbol": symbol,
        "action": signal.get("action", "?"),
        "confidence": signal.get("confidence", 0),
        "reason": (signal.get("reason") or "")[:120]
    }
    try:
        with open(log_path, "a", encoding="utf-8") as f:
            f.write(json.dumps(entry, ensure_ascii=False) + "\n")
    except Exception:
        pass


# ─── Trade Mode ───────────────────────────────────

@router.get("/trade_mode")
async def get_trade_mode():
    if not _bot_instance:
        return {"mode": "MANUAL"}
    return {"mode": _bot_instance.trade_mode}


@router.post("/trade_mode")
async def set_trade_mode_endpoint(request: Request):
    if not _bot_instance:
        return {"success": False, "message": "Bot not running"}
    body = await request.json()
    mode = body.get("mode", "").upper()
    success = _bot_instance.set_trade_mode(mode)
    return {"success": success, "mode": _bot_instance.trade_mode}


@router.get("/risk_guard")
async def get_risk_guard():
    if not _bot_instance:
        return {"is_locked": False, "message": "Bot not initialized"}
    return _bot_instance.risk_guard.get_status()


# ─── Trade History ────────────────────────────────

@router.get("/bot/trades")
async def get_bot_trades():
    """Арилжааны түүх — trade_memory.json-ээс."""
    if not _bot_instance:
        return {"trades": [], "stats": {}}

    trades = _bot_instance.memory.load_trades()

    closed = [t for t in trades if t.get('profit') is not None]
    wins = [t for t in closed if t.get('profit', 0) > 0]
    losses = [t for t in closed if t.get('profit', 0) < 0]
    total_pnl = sum(t.get('profit', 0) for t in closed)

    stats = {
        "total_trades": len(trades),
        "closed_trades": len(closed),
        "wins": len(wins),
        "losses": len(losses),
        "win_rate": round(len(wins) / len(closed) * 100, 1) if closed else 0,
        "total_pnl": round(total_pnl, 2),
        "avg_win": round(sum(t.get('profit', 0) for t in wins) / len(wins), 2) if wins else 0,
        "avg_loss": round(sum(t.get('profit', 0) for t in losses) / len(losses), 2) if losses else 0,
    }

    recent = list(reversed(trades[-50:]))
    return {"trades": recent, "stats": stats}
