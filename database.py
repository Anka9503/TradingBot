"""
Anka Trading - SQLite Database Setup
SQLAlchemy async engine + session management
"""
import os
import logging
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker
from sqlalchemy.orm import DeclarativeBase

DB_PATH = os.getenv("DB_PATH", os.path.join(os.path.dirname(__file__), "anka_trading.db"))
DATABASE_URL = f"sqlite+aiosqlite:///{DB_PATH}"

engine = create_async_engine(DATABASE_URL, echo=False)
async_session = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


async def init_db():
    """Create all tables if they don't exist."""
    try:
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
    except Exception as e:
        # Tables already exist — safe to ignore
        logging.getLogger(__name__).warning(f"init_db warning (tables may already exist): {e}")


async def get_db() -> AsyncSession:
    """FastAPI dependency - yields a database session."""
    async with async_session() as session:
        try:
            yield session
        finally:
            await session.close()
