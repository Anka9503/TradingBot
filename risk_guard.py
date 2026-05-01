"""
Anka Trading Bot — RiskGuard
Эрсдэлийн 3 давхар хамгаалалт:
  1. Өдрийн хамгийн их алдагдал (daily loss limit)
  2. Нийт drawdown хязгаар (max drawdown)
  3. Дараалсан алдагдлын дараа зогсох (consecutive loss cooldown)
"""
import os
import json
import logging
from datetime import datetime, timedelta

logger = logging.getLogger(__name__)
base_dir = os.path.dirname(os.path.abspath(__file__))


class RiskGuard:
    def __init__(self):
        self.max_daily_loss_pct = float(os.getenv('MAX_DAILY_LOSS_PCT', 3.0))
        self.max_drawdown_pct = float(os.getenv('MAX_DRAWDOWN_PCT', 10.0))
        self.max_consecutive_losses = int(os.getenv('MAX_CONSECUTIVE_LOSSES', 3))
        self.cooldown_minutes = int(os.getenv('LOSS_COOLDOWN_MINUTES', 60))

        self.peak_balance = 0.0
        self.daily_start_balance = 0.0
        self.daily_reset_date = None
        self.consecutive_losses = 0
        self.cooldown_until = None
        self.is_locked = False
        self.lock_reason = ""
        self.load_state()

    def save_state(self):
        try:
            state_path = os.path.join(base_dir, 'risk_guard_state.json')
            state = {
                "peak_balance": self.peak_balance,
                "daily_start_balance": self.daily_start_balance,
                "daily_reset_date": str(self.daily_reset_date) if self.daily_reset_date else None,
                "consecutive_losses": self.consecutive_losses,
                "cooldown_until": self.cooldown_until.isoformat() if self.cooldown_until else None,
                "is_locked": self.is_locked,
                "lock_reason": self.lock_reason
            }
            with open(state_path, 'w') as f:
                json.dump(state, f)
        except Exception as e:
            logger.error(f"RiskGuard state хадгалах алдаа: {e}")

    def load_state(self):
        state_path = os.path.join(base_dir, 'risk_guard_state.json')
        if os.path.exists(state_path):
            try:
                with open(state_path, 'r') as f:
                    state = json.load(f)
                    self.peak_balance = state.get("peak_balance", 0.0)
                    self.daily_start_balance = state.get("daily_start_balance", 0.0)
                    reset_date = state.get("daily_reset_date")
                    if reset_date:
                        self.daily_reset_date = datetime.strptime(reset_date, '%Y-%m-%d').date()
                    self.consecutive_losses = state.get("consecutive_losses", 0)
                    cooldown = state.get("cooldown_until")
                    if cooldown:
                        self.cooldown_until = datetime.fromisoformat(cooldown)
                    self.is_locked = state.get("is_locked", False)
                    self.lock_reason = state.get("lock_reason", "")
            except Exception as e:
                logger.error(f"RiskGuard state ачаалах алдаа: {e}")

    def update(self, balance, equity):
        today = datetime.now().date()
        state_changed = False

        if self.daily_reset_date != today:
            self.daily_reset_date = today
            self.daily_start_balance = balance
            self.is_locked = False
            self.lock_reason = ""
            if self.cooldown_until and datetime.now() >= self.cooldown_until:
                self.cooldown_until = None
            state_changed = True

        if balance > self.peak_balance:
            self.peak_balance = balance
            state_changed = True

        if state_changed:
            self.save_state()

    def record_trade_result(self, profit):
        if profit < 0:
            self.consecutive_losses += 1
            if self.consecutive_losses >= self.max_consecutive_losses:
                self.cooldown_until = datetime.now() + timedelta(minutes=self.cooldown_minutes)
        else:
            self.consecutive_losses = 0
            self.cooldown_until = None
        self.save_state()

    def can_trade(self, balance, equity):
        if self.cooldown_until and datetime.now() < self.cooldown_until:
            remaining = (self.cooldown_until - datetime.now()).seconds // 60
            return False, f"Cooldown: {remaining} min"

        if self.daily_start_balance > 0:
            daily_loss = self.daily_start_balance - equity
            daily_loss_pct = (daily_loss / self.daily_start_balance) * 100
            if daily_loss_pct >= self.max_daily_loss_pct:
                self.is_locked = True
                self.lock_reason = f"Daily loss: -{daily_loss_pct:.1f}%"
                return False, self.lock_reason

        if self.peak_balance > 0:
            drawdown = self.peak_balance - equity
            drawdown_pct = (drawdown / self.peak_balance) * 100
            if drawdown_pct >= self.max_drawdown_pct:
                self.is_locked = True
                self.lock_reason = f"Drawdown: -{drawdown_pct:.1f}%"
                return False, self.lock_reason

        return True, "OK"

    def get_status(self):
        return {
            "peak_balance": round(self.peak_balance, 2),
            "daily_start_balance": round(self.daily_start_balance, 2),
            "consecutive_losses": self.consecutive_losses,
            "is_locked": self.is_locked,
            "lock_reason": self.lock_reason,
            "cooldown_until": self.cooldown_until.isoformat() if self.cooldown_until else None,
            "max_daily_loss_pct": self.max_daily_loss_pct,
            "max_drawdown_pct": self.max_drawdown_pct,
            "max_consecutive_losses": self.max_consecutive_losses,
        }
