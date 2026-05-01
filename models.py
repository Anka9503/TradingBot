"""
Anka Trading Platform - Database Models
User accounts, MT5 credentials, Trade journal, Reports
"""
from datetime import datetime
from sqlalchemy import (
    Column, Integer, String, Boolean, DateTime, ForeignKey,
    Text, Float, Date, JSON, UniqueConstraint
)
from sqlalchemy.orm import relationship
from database import Base


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, autoincrement=True)
    email = Column(String(255), unique=True, nullable=False, index=True)
    name = Column(String(100), nullable=False)
    password_hash = Column(String(255), nullable=False)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    # Relationship
    mt5_credentials = relationship("MT5Credentials", back_populates="user", uselist=False)

    def to_dict(self):
        return {
            "id": self.id,
            "email": self.email,
            "name": self.name,
            "is_active": self.is_active,
            "mt5_configured": self.mt5_credentials is not None,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class MT5Credentials(Base):
    __tablename__ = "mt5_credentials"

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id"), unique=True, nullable=False)
    meta_api_token = Column(Text, nullable=False)
    meta_api_account_id = Column(String(255), nullable=False)
    mt5_login = Column(String(50), default="")
    server_name = Column(String(255), default="")
    is_connected = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    # Relationship
    user = relationship("User", back_populates="mt5_credentials")


class Trade(Base):
    """Импортлогдсон арилжааны бүртгэл"""
    __tablename__ = "trades"

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    symbol = Column(String(50), nullable=False, index=True)
    type = Column(String(10), nullable=False)  # BUY / SELL
    volume = Column(Float, nullable=False, default=0.01)
    open_price = Column(Float, nullable=True)
    close_price = Column(Float, nullable=True)
    open_time = Column(DateTime, nullable=True)
    close_time = Column(DateTime, nullable=True)
    profit = Column(Float, nullable=True)  # None = open trade
    swap = Column(Float, default=0)
    commission = Column(Float, default=0)
    notes = Column(Text, nullable=True)
    tags = Column(JSON, nullable=True)  # ["scalp", "momentum", ...]
    playbook_id = Column(Integer, nullable=True)
    screenshot_url = Column(String(500), nullable=True)
    imported_from = Column(String(50), default="mt5")  # mt5, manual, csv
    mt5_deal_id = Column(String(100), nullable=True, unique=True, index=True)
    status = Column(String(20), default="closed")  # open, closed, win, loss
    created_at = Column(DateTime, default=datetime.utcnow)

    # Relationships
    user = relationship("User", backref="trades")
    trade_notes = relationship("TradeNote", back_populates="trade", cascade="all, delete-orphan")

    def to_dict(self):
        return {
            "id": self.id,
            "user_id": self.user_id,
            "symbol": self.symbol,
            "type": self.type,
            "volume": self.volume,
            "open_price": self.open_price,
            "close_price": self.close_price,
            "open_time": self.open_time.isoformat() if self.open_time else None,
            "close_time": self.close_time.isoformat() if self.close_time else None,
            "profit": self.profit,
            "swap": self.swap,
            "commission": self.commission,
            "notes": self.notes,
            "tags": self.tags or [],
            "status": self.status,
            "mt5_deal_id": self.mt5_deal_id,
            "imported_from": self.imported_from,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "trade_notes": [n.to_dict() for n in self.trade_notes] if self.trade_notes else [],
        }


class DailyJournal(Base):
    """Өдрийн арилжааны тэмдэглэл"""
    __tablename__ = "daily_journals"

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    date = Column(Date, nullable=False, index=True)
    pre_market_notes = Column(Text, nullable=True)
    post_market_notes = Column(Text, nullable=True)
    mood = Column(Integer, nullable=True)  # 1-5
    lessons_learned = Column(Text, nullable=True)
    rating = Column(Integer, nullable=True)  # 1-5
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    __table_args__ = (
        UniqueConstraint('user_id', 'date', name='uq_user_daily_journal'),
    )

    user = relationship("User", backref="journals")

    def to_dict(self):
        return {
            "id": self.id,
            "user_id": self.user_id,
            "date": self.date.isoformat() if self.date else None,
            "pre_market_notes": self.pre_market_notes,
            "post_market_notes": self.post_market_notes,
            "mood": self.mood,
            "lessons_learned": self.lessons_learned,
            "rating": self.rating,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }


class TradeNote(Base):
    """Trade-д хавсаргасан тэмдэглэл"""
    __tablename__ = "trade_notes"

    id = Column(Integer, primary_key=True, autoincrement=True)
    trade_id = Column(Integer, ForeignKey("trades.id"), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    content = Column(Text, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    trade = relationship("Trade", back_populates="trade_notes")
    user = relationship("User", backref="trade_notes")

    def to_dict(self):
        return {
            "id": self.id,
            "trade_id": self.trade_id,
            "content": self.content,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }
