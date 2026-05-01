"""
Anka Trading Bot — TradeExecutor
Trade нээх, хаах, SL/TP тохируулах, DB хадгалах логик
"""
import logging
import pandas as pd
from datetime import datetime
from database import async_session
from models import Trade
from sqlalchemy import select, and_

logger = logging.getLogger(__name__)


class TradeExecutor:
    """Trade гүйцэтгэлийн бүх логикийг хариуцна."""

    PIP_MULTIPLIERS = {
        'XAU': 100.0,
        'XAG': 5000.0,
        'BTC': 1.0,
        'ETH': 1.0,
        'JPY': None,
        'DEFAULT': 100000.0,
    }

    def __init__(self, interface, strategy, memory, add_log_fn, config):
        self.interface = interface
        self.strategy = strategy
        self.memory = memory
        self.add_log = add_log_fn
        # config: { fixed_lot_size, risk_per_trade, min_lot, max_lot }
        self.fixed_lot_size = config.get('fixed_lot_size', 0.01)
        self.risk_per_trade = config.get('risk_per_trade', 1.0)
        self.min_lot = config.get('min_lot', 0.01)
        self.max_lot = config.get('max_lot', 0.5)

    def _get_pip_multiplier(self, symbol, price):
        sym = symbol.upper()
        for key, val in self.PIP_MULTIPLIERS.items():
            if key in sym:
                if val is None:
                    return 100000.0 / price
                return val
        return self.PIP_MULTIPLIERS['DEFAULT']

    def calculate_dynamic_lot(self, balance, entry_price, sl_price, symbol):
        try:
            risk_amount = balance * (self.risk_per_trade / 100.0)
            sl_dist = abs(entry_price - sl_price)
            if sl_dist == 0:
                return self.min_lot
            calculated_lot = risk_amount / (sl_dist * self._get_pip_multiplier(symbol, entry_price))
            calculated_lot = round(calculated_lot, 2)
            final_lot = max(self.min_lot, min(self.max_lot, calculated_lot))
            self.add_log(f"Lot [{symbol}]: Bal ${balance:.0f} | Risk ${risk_amount:.1f} | Dist {sl_dist:.4f} | Lot {final_lot}")
            return final_lot
        except Exception as e:
            self.add_log(f"Lot calc error [{symbol}]: {e} -> fallback {self.fixed_lot_size}", "ERROR")
            return self.fixed_lot_size

    async def execute_trade(self, symbol, action, lot, sl, tp, confidence, reason, latest_candles):
        """Signal-д тулгуурлан trade нээх + DB-д хадгалах."""
        # SL/TP-г current price + ATR-аар дахин тооцоолох
        exec_sl = sl
        exec_tp = tp
        try:
            profile = self.strategy._get_profile(symbol)
            PIP = profile.get('scalp_pip_size', 0.10)
            # Strategy-ийн signal-аас ирсэн SL/TP-г шууд ашиглана (ATR-д суурилсан)
            # Зөвхөн current price-ийн зөрүүгээр шилжүүлэх
            tick = await self.interface.get_symbol_price(symbol)
            if tick and sl and tp:
                if action == 'BUY':
                    cur = float(tick.get('ask') or tick.get('bid') or 0)
                else:
                    cur = float(tick.get('bid') or tick.get('ask') or 0)
                if cur > 0:
                    # Signal-ийн SL/TP зайг хадгалж, current price-д шилжүүлэх
                    sl_dist = abs(sl - exec_sl) if sl != exec_sl else abs(cur - sl)
                    tp_dist = abs(tp - exec_tp) if tp != exec_tp else abs(tp - cur)
                    # Strategy-ийн SL/TP зайг шууд ашиглах
                    sl_dist = abs(sl - cur) if action == 'BUY' else abs(sl - cur)
                    tp_dist = abs(tp - cur) if action == 'BUY' else abs(tp - cur)
                    if action == 'BUY':
                        exec_sl = round(cur - sl_dist, 2)
                        exec_tp = round(cur + tp_dist, 2)
                    else:
                        exec_sl = round(cur + sl_dist, 2)
                        exec_tp = round(cur - tp_dist, 2)
        except Exception as e:
            self.add_log(f"SL/TP recalc error: {e}", "SYSTEM")

        self.add_log(f"EXECUTE: {action} {symbol} | Lot: {lot} | SL={exec_sl:.2f} TP={exec_tp:.2f}", "TRADE")

        success = await self.interface.open_order(
            symbol=symbol,
            order_type=action,
            volume=lot,
            sl=exec_sl,
            tp=exec_tp
        )

        if success:
            entry_price = latest_candles.iloc[-1]['close'] if latest_candles is not None else None
            # trade_memory.json-д хадгалах (Claude суралцахад)
            self.memory.save_trade({
                "symbol": symbol,
                "action": action,
                "lot": lot,
                "sl": exec_sl,
                "tp": exec_tp,
                "confidence": confidence,
                "reason": reason,
                "profit": None,
                "entry_price": entry_price,
            })
            # SQLite DB-д хадгалах (Dashboard-д харуулахад)
            await self._save_trade_to_db(symbol, action, lot, entry_price, confidence, reason)
        return success

    async def _save_trade_to_db(self, symbol, action, lot, entry_price, confidence, reason):
        """Шинэ trade-г SQLite DB-д хадгалах."""
        try:
            async with async_session() as session:
                new_trade = Trade(
                    user_id=1,
                    symbol=symbol,
                    type=action,
                    volume=lot,
                    open_price=entry_price,
                    open_time=datetime.utcnow(),
                    status="open",
                    notes=f"Confidence: {confidence*100:.1f}% | {reason}",
                    imported_from="bot",
                )
                session.add(new_trade)
                await session.commit()
                self.add_log(f"[DB] Trade saved: {action} {symbol} @ {entry_price}", "SYSTEM")
        except Exception as e:
            self.add_log(f"[DB] Save error: {e}", "ERROR")

    async def update_closed_trade_in_db(self, deal):
        """Хаагдсан trade-г DB-д шинэчлэх."""
        try:
            symbol = deal.get('symbol', '')
            profit = deal.get('profit', 0) + deal.get('commission', 0) + deal.get('swap', 0)
            close_price = deal.get('price', 0)
            deal_id = str(deal.get('id', ''))

            async with async_session() as session:
                result = await session.execute(
                    select(Trade).where(
                        and_(Trade.symbol == symbol, Trade.status == "open")
                    ).order_by(Trade.open_time.desc()).limit(1)
                )
                trade = result.scalar_one_or_none()

                if trade:
                    trade.close_price = close_price
                    trade.close_time = datetime.utcnow()
                    trade.profit = profit
                    trade.swap = deal.get('swap', 0)
                    trade.commission = deal.get('commission', 0)
                    trade.status = "win" if profit > 0 else "loss"
                    trade.mt5_deal_id = deal_id
                    await session.commit()
                    self.add_log(f"[DB] Trade updated: {symbol} P&L=${profit:.2f} ({trade.status})", "SYSTEM")
                else:
                    # Нээлттэй trade олдоогүй — шинээр бүртгэх
                    exit_type = deal.get('type', '')
                    new_trade = Trade(
                        user_id=1,
                        symbol=symbol,
                        type="BUY" if exit_type == 'DEAL_TYPE_SELL' else "SELL",
                        volume=deal.get('volume', 0.01),
                        close_price=close_price,
                        close_time=datetime.utcnow(),
                        profit=profit,
                        swap=deal.get('swap', 0),
                        commission=deal.get('commission', 0),
                        status="win" if profit > 0 else "loss",
                        mt5_deal_id=deal_id,
                        imported_from="bot",
                    )
                    session.add(new_trade)
                    await session.commit()
                    self.add_log(f"[DB] Closed trade recorded: {symbol} P&L=${profit:.2f}", "SYSTEM")
        except Exception as e:
            self.add_log(f"[DB] Update error: {e}", "ERROR")

    async def manage_existing_position(self, symbol, pos, action, sig_sl, sig_tp, c_m15):
        """Нээлттэй position удирдах: trailing stop, breakeven, reversal."""
        try:
            pos_id = pos['id']
            pos_type = pos['type']
            current_sl = pos.get('stopLoss')
            current_tp = pos.get('takeProfit')
            current_price = float(c_m15.iloc[-1]['close'])
            entry_price = float(pos.get('openPrice', current_price))

            profile = self.strategy._get_profile(symbol)
            PIP = profile.get('scalp_pip_size', 0.10)

            # ATR тооцоолох
            atr_df = c_m15.copy()
            for col in ['high', 'low', 'close']:
                atr_df[col] = pd.to_numeric(atr_df[col], errors='coerce')
            atr_df = atr_df.dropna(subset=['high', 'low', 'close'])
            if len(atr_df) >= 14:
                high = atr_df['high'].values
                low = atr_df['low'].values
                close = atr_df['close'].values
                tr_list = [high[0] - low[0]]
                for i in range(1, len(high)):
                    tr_list.append(max(high[i] - low[i], abs(high[i] - close[i-1]), abs(low[i] - close[i-1])))
                atr = sum(tr_list[-14:]) / 14
            else:
                atr = 30 * PIP  # fallback

            # SL/TP аль нэг нь байхгүй, МӨӨН хэрэглэгч гараар тавиагүй бол тохируулах
            if not current_sl and not current_tp:
                await self.interface.modify_position(pos_id, sig_sl, sig_tp)
                self.add_log(f"[{symbol}] SL/TP set: SL={sig_sl} TP={sig_tp}", "TRADE")

            # Trailing Stop (ATR-д суурилсан)
            trail_dist = round(atr * 1.0, 2)       # ATR × 1.0 зайтай trail
            breakeven_trigger = round(atr * 1.5, 2) # ATR × 1.5 ашигтай бол breakeven
            trail_trigger = round(atr * 2.5, 2)     # ATR × 2.5 ашигтай бол trailing

            new_sl = None
            if 'BUY' in pos_type:
                profit = current_price - entry_price
                if profit >= trail_trigger:
                    pot_sl = round(current_price - trail_dist, 2)
                    if not current_sl or pot_sl > float(current_sl):
                        new_sl = pot_sl
                        self.add_log(f"TRAIL [{symbol}] BUY +{profit/PIP:.0f}pip -> SL {new_sl:.2f} (ATR trail)", "TRADE")
                elif profit >= breakeven_trigger:
                    pot_sl = round(entry_price + 1 * PIP, 2)
                    if not current_sl or pot_sl > float(current_sl):
                        new_sl = pot_sl
                        self.add_log(f"BREAKEVEN [{symbol}] BUY +{profit/PIP:.0f}pip -> SL {new_sl:.2f}", "TRADE")

            elif 'SELL' in pos_type:
                profit = entry_price - current_price
                if profit >= trail_trigger:
                    pot_sl = round(current_price + trail_dist, 2)
                    if not current_sl or pot_sl < float(current_sl):
                        new_sl = pot_sl
                        self.add_log(f"TRAIL [{symbol}] SELL +{profit/PIP:.0f}pip -> SL {new_sl:.2f} (ATR trail)", "TRADE")
                elif profit >= breakeven_trigger:
                    pot_sl = round(entry_price - 1 * PIP, 2)
                    if not current_sl or pot_sl < float(current_sl):
                        new_sl = pot_sl
                        self.add_log(f"BREAKEVEN [{symbol}] SELL +{profit/PIP:.0f}pip -> SL {new_sl:.2f}", "TRADE")

            if new_sl:
                await self.interface.modify_position(pos_id, new_sl, current_tp)

            # Reversal: signal эсрэг бол хаах
            if ('BUY' in pos_type and action == 'SELL') or ('SELL' in pos_type and action == 'BUY'):
                self.add_log(f"REVERSAL [{symbol}]: closing position", "TRADE")
                await self.interface.close_all_positions(symbol)

        except Exception as e:
            self.add_log(f"Error managing position {symbol}: {e}", "ERROR")
