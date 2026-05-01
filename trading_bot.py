"""
Anka Trading Bot — Үндсэн бот
MetaAPI + ML Strategy + RiskGuard + TradeExecutor
"""
import asyncio
import os
import logging
import traceback
from datetime import datetime, timedelta
from dotenv import load_dotenv

from mt5_interface import MT5Interface
from strategy_provider import StrategyProvider
from news_provider import NewsProvider
from trade_memory import TradeMemory
from risk_guard import RiskGuard
from trade_executor import TradeExecutor
from database import init_db

# .env ачаалах
base_dir = os.path.dirname(os.path.abspath(__file__))
load_dotenv(os.path.join(base_dir, '.env'), override=True)

logger = logging.getLogger(__name__)


class TradingBot:
    def __init__(self):
        self.interface = MT5Interface()
        self.strategy = StrategyProvider()
        self.news = NewsProvider()
        self.memory = TradeMemory()
        self.risk_guard = RiskGuard()

        self.symbols = [s.strip() for s in os.getenv('SYMBOLS', 'XAUUSD.s').split(',') if s.strip()]

        # TradeExecutor-д дамжуулах тохиргоо
        executor_config = {
            'fixed_lot_size': float(os.getenv('LOT_SIZE', 0.01)),
            'risk_per_trade': float(os.getenv('RISK_PER_TRADE', 1.0)),
            'min_lot': 0.01,
            'max_lot': float(os.getenv('MAX_LOT', 0.5)),
        }
        self.executor = TradeExecutor(
            interface=self.interface,
            strategy=self.strategy,
            memory=self.memory,
            add_log_fn=self.add_log,
            config=executor_config,
        )

        # Төлөв
        self.is_running = False
        self.live_prices = {}
        self.account_data = None
        self.positions_data = {}
        self.latest_candles = {}
        self.last_signals = {}
        self.last_news_update = datetime.min
        self.logs = []
        self.max_logs = 200
        self.last_deal_id = self._load_last_deal_id()
        self.loop_count = 0
        self.trade_mode = "AUTO"
        self.pending_signals = {}

        # Symbol бүрийн анхны төлөв
        for s in self.symbols:
            self.positions_data[s] = []
            self.latest_candles[s] = None
            self.last_signals[s] = {"action": "WAIT", "confidence": 0, "reason": "Эхлүүлж байна...", "time": None}

    # ─── Горим удирдлага ─────────────────────────────

    def set_trade_mode(self, mode: str) -> bool:
        """AUTO/MANUAL горим сэлгэх."""
        mode = mode.upper()
        if mode in ("AUTO", "MANUAL"):
            self.trade_mode = mode
            self.add_log(f"Горим солигдлоо: {mode}")
            return True
        return False

    def approve_signal(self, symbol: str) -> bool:
        """MANUAL горимд: хүлээгдэж буй signal-г зөвшөөрөх."""
        signal = self.pending_signals.pop(symbol, None)
        if signal:
            asyncio.create_task(self._execute_approved_signal(signal))
            return True
        return False

    def reject_signal(self, symbol: str) -> bool:
        """MANUAL горимд: хүлээгдэж буй signal-г татгалзах."""
        signal = self.pending_signals.pop(symbol, None)
        if signal:
            self.add_log(f"[{symbol}] Signal rejected: {signal['action']}", "SYSTEM")
            return True
        return False

    async def _execute_approved_signal(self, signal):
        """Зөвшөөрөгдсөн signal-г гүйцэтгэх."""
        symbol = signal['symbol']
        await self.executor.execute_trade(
            symbol=symbol,
            action=signal['action'],
            lot=signal['lot'],
            sl=signal['sl'],
            tp=signal['tp'],
            confidence=signal['confidence'],
            reason=signal['reason'],
            latest_candles=self.latest_candles.get(symbol),
        )
        await self._update_local_data()

    # ─── Лог ──────────────────────────────────────────

    def add_log(self, message, level="INFO"):
        entry = {
            "time": datetime.now().strftime("%H:%M:%S"),
            "message": message,
            "level": level
        }
        self.logs.append(entry)
        if len(self.logs) > self.max_logs:
            self.logs = self.logs[-self.max_logs:]
        logger.info(message)

    # ─── Deal ID хадгалах ────────────────────────────

    def _load_last_deal_id(self):
        path = os.path.join(base_dir, 'last_deal_id.txt')
        try:
            if os.path.exists(path):
                with open(path, 'r') as f:
                    val = f.read().strip()
                    return val if val else None
        except Exception:
            pass
        return None

    def _save_last_deal_id(self, deal_id):
        path = os.path.join(base_dir, 'last_deal_id.txt')
        try:
            with open(path, 'w') as f:
                f.write(str(deal_id))
        except Exception:
            pass

    # ─── Дата шинэчлэл ──────────────────────────────

    async def _update_local_data(self):
        try:
            acc = await self.interface.get_account_information()
            if acc:
                self.account_data = acc
            all_pos = await self.interface.get_positions()
            self.positions_data = {}
            for s in self.symbols:
                self.positions_data[s] = [p for p in all_pos if p['symbol'] == s]
        except Exception as e:
            self.add_log(f"Error updating local data: {e}", "ERROR")

    async def _data_refresh_loop(self):
        """Live price шинэчлэлийн loop."""
        await asyncio.sleep(5)
        while self.is_running:
            try:
                if self.interface.connection:
                    for symbol in self.symbols:
                        try:
                            tick = await self.interface.get_symbol_price(symbol)
                            if tick:
                                self.live_prices[symbol] = {
                                    "bid": tick.get('bid', 0),
                                    "ask": tick.get('ask', 0),
                                    "time": datetime.now().isoformat()
                                }
                        except Exception:
                            pass
            except Exception:
                pass
            await asyncio.sleep(5)

    # ─── Үндсэн loop ─────────────────────────────────

    async def start(self):
        self.add_log("--- STARTING TRADING BOT ---", "SYSTEM")
        await init_db()
        if not await self.interface.connect():
            self.add_log("Failed to initialize connection. Exiting.", "ERROR")
            return

        self.is_running = True
        self.live_prices = {}
        asyncio.create_task(self._data_refresh_loop())
        self.add_log(f"Bot monitoring: {', '.join(self.symbols)} (Mode: {self.trade_mode})", "SYSTEM")

        while self.is_running:
            try:
                self.loop_count += 1
                if self.loop_count % 10 == 1:
                    self.add_log(f"Heartbeat: Cycle {self.loop_count}. Scanning {len(self.symbols)} symbols.", "SYSTEM")

                # Мэдээ шинэчлэх (30 минут тутам)
                if datetime.now() - self.last_news_update > timedelta(minutes=30):
                    await self.news.fetch_news()
                    self.last_news_update = datetime.now()

                # Connection health check
                try:
                    if self.interface.connection:
                        await asyncio.wait_for(
                            self.interface.connection.get_account_information(),
                            timeout=5
                        )
                except Exception:
                    self.add_log("Connection lost. Reconnecting...", "ERROR")
                    if not await self.interface.reconnect():
                        # Exponential backoff: 30s → 60s → 120s → 240s (max 5min)
                        wait_time = min(30 * (2 ** getattr(self, '_reconnect_fails', 0)), 300)
                        self._reconnect_fails = getattr(self, '_reconnect_fails', 0) + 1
                        self.add_log(f"Reconnect failed. Waiting {wait_time}s. (attempt {self._reconnect_fails})", "ERROR")
                        await asyncio.sleep(wait_time)
                        continue
                    else:
                        self._reconnect_fails = 0

                await self._update_local_data()
                if not self.account_data:
                    self.add_log("Account data not ready. Retrying...", "ERROR")
                    await asyncio.sleep(5)
                    continue

                self.risk_guard.update(
                    self.account_data.get('balance', 0),
                    self.account_data.get('equity', 0)
                )

                # Trade history tracking
                all_history = await self.interface.get_historical_trades(limit=50)
                await self._check_closed_trades(all_history)

                # Symbol бүрийг шинжлэх
                tasks = [self.process_symbol(symbol, all_history) for symbol in self.symbols]
                await asyncio.gather(*tasks)

                if self.loop_count % 5 == 0:
                    summary = ", ".join([
                        f"{s}: {self.last_signals[s]['action']}"
                        for s in self.symbols if s in self.last_signals
                    ])
                    self.add_log(f"Market Scan: {summary}", "SYSTEM")

                await asyncio.sleep(10)

            except Exception as e:
                self.add_log(f"Main loop error: {e}", "ERROR")
                await asyncio.sleep(60)

    async def _check_closed_trades(self, all_history):
        """Хаагдсан trade-уудыг илрүүлж RiskGuard + DB шинэчлэх."""
        try:
            if not all_history:
                return
            current_latest_id = all_history[0].get('id')
            if self.last_deal_id is not None and current_latest_id != self.last_deal_id:
                for deal in all_history:
                    if deal.get('id') == self.last_deal_id:
                        break
                    if deal.get('entryType') in ['DEAL_ENTRY_OUT', 'DEAL_ENTRY_INOUT']:
                        profit = deal.get('profit', 0) + deal.get('commission', 0) + deal.get('swap', 0)
                        self.risk_guard.record_trade_result(profit)

                        # Гараар хийсэн trade бол trade_memory-д шинээр нэмэх
                        deal_id = deal.get('id', '')
                        existing = [t for t in self.memory.load_trades() if t.get('deal_id') == deal_id]
                        if not existing:
                            self.memory.save_trade({
                                'deal_id': deal_id,
                                'symbol': deal.get('symbol', ''),
                                'action': 'BUY' if deal.get('type') == 'DEAL_TYPE_BUY' else 'SELL',
                                'profit': profit,
                                'reason': 'Manual/External trade',
                                'open_price': deal.get('price'),
                                'close_price': deal.get('price'),
                                'volume': deal.get('volume', 0.01),
                                'closed_at': deal.get('brokerTime', ''),
                            })
                        else:
                            self.memory.update_last_trade_profit(deal.get('symbol'), profit)

                        self.add_log(f"Trade Closed [{deal.get('symbol')}]: ${profit:.2f}", "SYSTEM")
                        await self.executor.update_closed_trade_in_db(deal)
            self.last_deal_id = current_latest_id
            self._save_last_deal_id(current_latest_id)
        except Exception as e:
            self.add_log(f"Error checking trade history: {e}", "ERROR")

    # ─── Symbol боловсруулалт ────────────────────────

    async def process_symbol(self, symbol, all_history):
        try:
            if self.risk_guard.get_status()['is_locked']:
                return

            # Candle татах: H4 + H1 + M30 + M15 + M5
            try:
                results = await asyncio.wait_for(asyncio.gather(
                    self.interface.get_latest_candles(symbol, timeframe='4h', limit=200),
                    self.interface.get_latest_candles(symbol, timeframe='1h', limit=300),
                    self.interface.get_latest_candles(symbol, timeframe='30m', limit=100),
                    self.interface.get_latest_candles(symbol, timeframe='15m', limit=100),
                    self.interface.get_latest_candles(symbol, timeframe='5m', limit=60),
                ), timeout=30)
                c_h4, c_h1, c_m30, c_m15, c_m5 = results
            except (TimeoutError, Exception) as e:
                self.last_signals[symbol] = {
                    "action": "WAIT", "confidence": 0,
                    "reason": f"[{symbol}] Candle fetch error: {str(e)[:80]}",
                    "time": datetime.now().isoformat()
                }
                return

            # M30/M15/M5 заавал байх ёстой
            if any(c is None for c in [c_m30, c_m15, c_m5]):
                self.last_signals[symbol] = {
                    "action": "WAIT", "confidence": 0,
                    "reason": f"[{symbol}] Candle data empty",
                    "time": datetime.now().isoformat()
                }
                return

            for label, df, req in [('m30', c_m30, 30), ('m15', c_m15, 60), ('m5', c_m5, 30)]:
                if len(df) < req:
                    self.last_signals[symbol] = {
                        "action": "WAIT", "confidence": 0,
                        "reason": f"[{symbol}] {label.upper()} data insufficient: {len(df)}/{req}",
                        "time": datetime.now().isoformat()
                    }
                    return

            self.latest_candles[symbol] = c_m15

            try:
                self.positions_data[symbol] = await asyncio.wait_for(
                    self.interface.get_positions(symbol), timeout=15
                )
            except Exception:
                return

            current_pos = self.positions_data[symbol]
            multi_data = {'h4': c_h4, 'h1': c_h1, 'm30': c_m30, 'm15': c_m15, 'm5': c_m5}

            # Signal үүсгэх
            try:
                action, confidence, sl, tp, reason = await asyncio.wait_for(
                    self.strategy.generate_signal(
                        multi_data, self.account_data, all_history,
                        upcoming_news=self.news.get_upcoming_high_impact(60),
                        sentiment=self.news.get_market_sentiment(),
                        memory_summary=self.memory.get_recent_summary(),
                        symbol=symbol
                    ),
                    timeout=30
                )
            except TimeoutError:
                self.add_log(f"Strategy analysis timed out for {symbol}", "SYSTEM")
                return
            except Exception as e:
                self.add_log(f"Error in strategy for {symbol}: {e}", "SYSTEM")
                traceback.print_exc()
                return

            self.last_signals[symbol] = {
                "action": action, "confidence": confidence,
                "reason": reason, "time": datetime.now().isoformat()
            }

            # Нээлттэй position байвал удирдах
            if current_pos:
                await self.executor.manage_existing_position(symbol, current_pos[0], action, sl, tp, c_m15)
                return

            # Шинэ trade нээх нөхцөл
            if action == "WAIT" or confidence <= 0.50:
                return
            if len(current_pos) >= 1:
                return

            can_trade, risk_reason = self.risk_guard.can_trade(
                self.account_data.get('balance', 0),
                self.account_data.get('equity', 0)
            )
            if not can_trade:
                self.add_log(f"[{symbol}] {action} blocked: {risk_reason}", "RISK")
                return

            # Spread шалгалт
            try:
                tick = await self.interface.get_symbol_price(symbol)
                if tick:
                    spread = tick.get('ask', 0) - tick.get('bid', 0)
                    atr_val = self.strategy.prepare_features(c_m15, self.account_data)
                    if atr_val is not None:
                        current_atr = atr_val.iloc[-1]['_ATR']
                        if current_atr > 0 and spread > current_atr * 0.3:
                            self.add_log(f"Spread too high [{symbol}]: {spread:.2f} (ATR: {current_atr:.2f})", "RISK")
                            return
            except Exception as e:
                self.add_log(f"Spread check error [{symbol}]: {e}", "SYSTEM")

            # Lot тооцоолох
            current_price = c_m15.iloc[-1]['close']
            dynamic_lot = self.executor.calculate_dynamic_lot(
                self.account_data.get('balance', 0), current_price, sl, symbol
            )
            self.add_log(f"SIGNAL: {action} {symbol} ({confidence*100:.1f}%) | Lot: {dynamic_lot}", "SIGNAL")

            # AUTO горим: шууд гүйцэтгэх
            if self.trade_mode == "AUTO":
                await self.executor.execute_trade(
                    symbol, action, dynamic_lot, sl, tp, confidence, reason,
                    self.latest_candles.get(symbol)
                )
                await self._update_local_data()
            else:
                # MANUAL горим: pending_signals-д хадгалж dashboard-д харуулах
                self.pending_signals[symbol] = {
                    "symbol": symbol,
                    "action": action,
                    "lot": dynamic_lot,
                    "sl": sl,
                    "tp": tp,
                    "confidence": confidence,
                    "reason": reason,
                    "time": datetime.now().isoformat(),
                }
                self.add_log(f"[{symbol}] Signal pending approval: {action} ({confidence*100:.1f}%)", "SIGNAL")

        except Exception as e:
            self.add_log(f"Error in process_symbol({symbol}): {e}", "ERROR")

    def stop(self):
        self.is_running = False
        logger.info("Stopping bot...")


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format='%(asctime)s [%(levelname)s] %(message)s')
    from dashboard_api import run_api
    bot = TradingBot()

    async def main():
        await asyncio.gather(
            bot.start(),
            run_api(bot)
        )

    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        bot.stop()
