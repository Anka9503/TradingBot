"""
Anka Trading Platform — Local AI Chat Router
Ollama (Qwen2.5) ашигласан local AI зөвлөх
"""
import os
import logging
import aiohttp
from typing import Optional
from datetime import datetime
from fastapi import APIRouter, Request
from pydantic import BaseModel

logger = logging.getLogger(__name__)
router = APIRouter(tags=["chat"])

OLLAMA_URL = os.getenv("OLLAMA_URL", "http://localhost:11434")
OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "anka-trading")

# Bot instance
_get_bot = None


def set_bot_getter(getter_fn):
    global _get_bot
    _get_bot = getter_fn


class ChatRequest(BaseModel):
    message: str
    history: list = []


def _build_bot_context():
    """Bot-ийн одоогийн байдлыг текст болгох."""
    bot = _get_bot() if _get_bot else None
    if not bot:
        return ""

    acct = bot.account_data or {}
    sym = bot.symbols[0] if bot.symbols else "XAUUSD.s"
    sig = bot.last_signals.get(sym, {})
    rg = bot.risk_guard.get_status()
    pos_count = sum(len(v) for v in bot.positions_data.values())

    # Trade memory stats
    trades = bot.memory.load_trades()
    closed = [t for t in trades if t.get('profit') is not None]
    wins = [t for t in closed if t.get('profit', 0) > 0]
    total_pnl = sum(t.get('profit', 0) for t in closed)
    win_rate = round(len(wins) / len(closed) * 100, 1) if closed else 0

    context = f"""=== БОТИЙН ОДООГИЙН БАЙДАЛ ===
Symbol: {sym}
Balance: ${acct.get('balance', 0):.2f} | Equity: ${acct.get('equity', 0):.2f}
Signal: {sig.get('action', 'WAIT')} (Confidence: {sig.get('confidence', 0):.1%})
Mode: {bot.trade_mode}
Open Positions: {pos_count}
RiskGuard: locked={rg.get('is_locked', False)} | consecutive_losses={rg.get('consecutive_losses', 0)}

=== АРИЛЖААНЫ СТАТИСТИК ===
Нийт: {len(trades)} | Хаагдсан: {len(closed)} | Win Rate: {win_rate}%
Нийт P&L: ${total_pnl:.2f} | Wins: {len(wins)} | Losses: {len(closed) - len(wins)}

=== СҮҮЛИЙН SIGNAL ===
{sig.get('reason', 'Мэдээлэл байхгүй')[:500]}"""

    # Сүүлийн 5 trade
    recent = trades[-5:] if trades else []
    if recent:
        lines = []
        for t in recent:
            p = t.get('profit', 0) or 0
            lines.append(f"  {t.get('action','?')} {t.get('symbol','?')} P&L:${p:.2f}")
        context += "\n\n=== СҮҮЛИЙН 5 АРИЛЖАА ===\n" + "\n".join(lines)

    return context


async def _call_ollama(message: str, history: list, context: str):
    """Ollama API-руу request илгээх."""
    messages = []

    # Context-г system message болгож нэмэх
    if context:
        messages.append({
            "role": "system",
            "content": f"Одоогийн бот мэдээлэл:\n\n{context}\n\nЭнэ мэдээллийг ашиглан хэрэглэгчид туслаарай."
        })

    # Chat history
    for h in history[-10:]:
        messages.append({"role": h["role"], "content": h["content"]})

    messages.append({"role": "user", "content": message})

    try:
        async with aiohttp.ClientSession() as session:
            async with session.post(
                f"{OLLAMA_URL}/api/chat",
                json={
                    "model": OLLAMA_MODEL,
                    "messages": messages,
                    "stream": False,
                },
                timeout=aiohttp.ClientTimeout(total=120)
            ) as resp:
                if resp.status == 200:
                    data = await resp.json()
                    return data.get("message", {}).get("content", "Хариулт авч чадсангүй.")
                else:
                    error_text = await resp.text()
                    logger.error(f"Ollama error {resp.status}: {error_text}")
                    # Model олдохгүй бол qwen2.5:7b-г ашиглах
                    if resp.status == 404:
                        async with session.post(
                            f"{OLLAMA_URL}/api/chat",
                            json={
                                "model": "qwen2.5:7b",
                                "messages": messages,
                                "stream": False,
                            },
                            timeout=aiohttp.ClientTimeout(total=120)
                        ) as resp2:
                            if resp2.status == 200:
                                data = await resp2.json()
                                return data.get("message", {}).get("content", "Хариулт авч чадсангүй.")
                    return f"Ollama алдаа: Model ажиллахгүй байна. Ollama app нээлттэй эсэхийг шалгана уу."
    except aiohttp.ClientConnectorError:
        return "Ollama холбогдож чадсангүй. Ollama app-г нээнэ үү (Applications > Ollama)."
    except Exception as e:
        logger.error(f"Ollama call error: {e}")
        return f"Алдаа гарлаа: {str(e)[:100]}"


# ─── Endpoints ────────────────────────────────────

@router.post("/chat")
async def chat_endpoint(req: ChatRequest):
    """Local AI Chat — Ollama + Qwen2.5."""
    context = _build_bot_context()
    response = await _call_ollama(req.message, req.history, context)
    return {"response": response}


@router.get("/chat/status")
async def chat_status():
    """Ollama ажиллаж байгаа эсэхийг шалгах."""
    try:
        async with aiohttp.ClientSession() as session:
            async with session.get(
                f"{OLLAMA_URL}/api/tags",
                timeout=aiohttp.ClientTimeout(total=5)
            ) as resp:
                if resp.status == 200:
                    data = await resp.json()
                    models = [m.get("name", "") for m in data.get("models", [])]
                    return {
                        "status": "online",
                        "models": models,
                        "active_model": OLLAMA_MODEL,
                    }
        return {"status": "offline"}
    except Exception:
        return {"status": "offline", "message": "Ollama ажиллахгүй байна"}
