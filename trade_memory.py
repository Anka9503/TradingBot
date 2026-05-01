"""
Anka Trading Bot — TradeMemory
Сүүлийн 100 арилжааг хадгалж, Claude-д суралцуулна.
"""
import json
import os
import logging
from datetime import datetime

logger = logging.getLogger(__name__)


class TradeMemory:
    def __init__(self, path=None):
        base_dir = os.path.dirname(os.path.abspath(__file__))
        self.path = path or os.path.join(base_dir, 'trade_memory.json')

    def load_trades(self) -> list:
        if not os.path.exists(self.path):
            return []
        try:
            with open(self.path, 'r', encoding='utf-8') as f:
                return json.load(f)
        except Exception:
            return []

    def save_trade(self, trade: dict):
        """Арилжааны үр дүнг хадгалах."""
        trades = self.load_trades()
        trade['saved_at'] = datetime.now().isoformat()
        trades.append(trade)
        trades = trades[-100:]
        with open(self.path, 'w', encoding='utf-8') as f:
            json.dump(trades, f, ensure_ascii=False, indent=2)
        logger.info(f"Trade Memory: {len(trades)} арилжаа хадгалагдсан.")

    def update_last_trade_profit(self, symbol: str, profit: float):
        """Trade хаагдахад сүүлийн trade-д profit бичих."""
        trades = self.load_trades()
        for t in reversed(trades):
            if t.get('symbol') == symbol and t.get('profit') is None:
                t['profit'] = profit
                t['closed_at'] = datetime.now().isoformat()
                with open(self.path, 'w', encoding='utf-8') as f:
                    json.dump(trades, f, ensure_ascii=False, indent=2)
                logger.info(f"Trade Memory Updated: {symbol} profit=${profit:.2f}")
                return
        logger.warning(f"Trade Memory: {symbol}-д тохирох trade олдсонгүй.")

    def get_recent_summary(self, limit=10) -> str:
        """Claude-д дамжуулах сүүлийн арилжааны хураангуй."""
        trades = self.load_trades()
        if not trades:
            return "Өмнөх арилжааны мэдээлэл байхгүй."

        recent = trades[-limit:]
        wins = [t for t in recent if (t.get('profit') or 0) > 0]
        losses = [t for t in recent if (t.get('profit') or 0) < 0]
        total_pnl = sum((t.get('profit') or 0) for t in recent)

        lines = [
            f"Сүүлийн {len(recent)} арилжаа:",
            f"  Ашигтай: {len(wins)} | Алдагдалтай: {len(losses)}",
            f"  Нийт P&L: ${total_pnl:.2f}",
            "",
            "Сүүлийн арилжаанууд:"
        ]
        for t in recent[-5:]:
            profit = t.get('profit') or 0
            emoji = "+" if profit > 0 else "-" if profit < 0 else "~"
            lines.append(
                f"  {emoji} {t.get('symbol','?')} {t.get('action','?')} | "
                f"P&L: ${profit:.2f} | "
                f"Шалтгаан: {t.get('reason', 'тодорхойгүй')[:60]}"
            )

        if losses:
            loss_reasons = [t.get('reason', '') for t in losses[-3:]]
            lines.append(f"\nСүүлийн алдагдлын шалтгаанууд: {loss_reasons}")

        pattern = self.get_loss_pattern_analysis()
        if pattern:
            lines.append(pattern)

        return "\n".join(lines)

    def get_win_rate(self) -> float:
        trades = self.load_trades()
        if not trades:
            return 0.0
        wins = sum(1 for t in trades if (t.get('profit') or 0) > 0)
        return wins / len(trades) * 100

    def get_loss_pattern_analysis(self) -> str:
        """Алдагдсан trade-уудын pattern шинжилгээ."""
        trades = self.load_trades()
        losses = [t for t in trades if (t.get('profit') or 0) < 0]
        if not losses:
            return ""

        lines = [f"\nАЛДАГДЛЫН PATTERN ({len(losses)} алдагдал):"]

        # Counter-trend vs Trend
        counter_losses = [t for t in losses if 'Counter-trend' in (t.get('reason') or '')]
        trend_losses = [t for t in losses if 'Counter-trend' not in (t.get('reason') or '')]
        if counter_losses:
            avg_ct = sum((t.get('profit') or 0) for t in counter_losses) / len(counter_losses)
            lines.append(f"  Counter-trend алдагдал: {len(counter_losses)} удаа (дундаж: ${avg_ct:.2f})")
        if trend_losses:
            avg_tr = sum((t.get('profit') or 0) for t in trend_losses) / len(trend_losses)
            lines.append(f"  Trend алдагдал: {len(trend_losses)} удаа (дундаж: ${avg_tr:.2f})")

        # Symbol тус бүрээр
        symbols = set(t.get('symbol', '?') for t in losses)
        for sym in symbols:
            sym_losses = [t for t in losses if t.get('symbol') == sym]
            total = sum((t.get('profit') or 0) for t in sym_losses)
            lines.append(f"  {sym}: {len(sym_losses)} алдагдал (нийт: ${total:.2f})")

        # BUY vs SELL
        buy_losses = [t for t in losses if t.get('action') == 'BUY']
        sell_losses = [t for t in losses if t.get('action') == 'SELL']
        if buy_losses or sell_losses:
            lines.append(f"  BUY алдагдал: {len(buy_losses)} | SELL алдагдал: {len(sell_losses)}")

        return "\n".join(lines)
