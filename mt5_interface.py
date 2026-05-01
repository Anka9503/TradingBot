"""
Anka Trading Bot — MT5 Interface
MetaAPI-аар MetaTrader 5 холбогдох, trade хийх
"""
import asyncio
import os
import logging
from typing import Optional, List
from metaapi_cloud_sdk import MetaApi
from dotenv import load_dotenv
import pandas as pd
from datetime import datetime, timedelta

base_dir = os.path.dirname(os.path.abspath(__file__))
load_dotenv(os.path.join(base_dir, '.env'), override=True)

logger = logging.getLogger(__name__)


class MT5Interface:
    def __init__(self):
        self.token = os.getenv('META_API_TOKEN')
        self.account_id = os.getenv('META_API_ACCOUNT_ID')

        if not self.token or not self.account_id:
            logger.error("META_API_TOKEN эсвэл META_API_ACCOUNT_ID олдсонгүй! .env файлаа шалгана уу.")

        self.api = None
        self.account = None
        self.connection = None

    async def connect(self) -> bool:
        """MetaAPI account-д холбогдох (retry логиктой)."""
        max_retries = 3
        for attempt in range(max_retries):
            try:
                if not self.api:
                    self.api = MetaApi(self.token)

                masked_id = f"***{self.account_id[-6:]}" if self.account_id else "???"
                logger.info(f"Connecting to account {masked_id} (Attempt {attempt+1}/{max_retries})...")
                self.account = await self.api.metatrader_account_api.get_account(self.account_id)

                if self.account.state != 'DEPLOYED':
                    logger.info(f"Account state: {self.account.state}. Deploying...")
                    await self.account.deploy()

                logger.info("Waiting for account to be connected...")
                await asyncio.wait_for(self.account.wait_connected(), timeout=30)

                logger.info("Establishing RPC connection...")
                self.connection = self.account.get_rpc_connection()
                await self.connection.connect()

                logger.info("Synchronizing...")
                try:
                    await asyncio.wait_for(self.connection.wait_synchronized(), timeout=30)
                    logger.info("Successfully connected and synchronized via RPC.")
                    return True
                except asyncio.TimeoutError:
                    logger.error("Synchronization timed out.")
                    return False

            except Exception as e:
                logger.error(f"Connection attempt {attempt+1} failed: {e}")
                if attempt < max_retries - 1:
                    await asyncio.sleep(5)
                else:
                    return False

    async def reconnect(self) -> bool:
        """Connection тасарсан үед дахин холбох."""
        logger.info("Reconnecting to MetaAPI...")
        # Хуучин холболтыг зөв хаах (429 rate limit-ээс сэргийлэх)
        try:
            if self.connection:
                await self.connection.close()
        except Exception:
            pass
        try:
            if self.api:
                await self.api.close()
        except Exception:
            pass
        self.connection = None
        self.account = None
        self.api = None
        # Rate limit-ээс сэргийлж 10 секунд хүлээх
        await asyncio.sleep(10)
        return await self.connect()

    async def get_latest_candles(self, symbol: str, timeframe: str = '1h', limit: int = 100) -> Optional[pd.DataFrame]:
        """OHLCV candle data татах."""
        try:
            if not self.account:
                return None

            tf_minutes = {
                '1m': 1, '5m': 5, '15m': 15, '30m': 30,
                '1h': 60, '4h': 240, '1d': 1440
            }
            minutes = tf_minutes.get(timeframe, 60)
            start_time = datetime.utcnow() - timedelta(minutes=minutes * limit)

            candles = await asyncio.wait_for(
                self.account.get_historical_candles(symbol, timeframe, start_time),
                timeout=25
            )
        except Exception as e:
            logger.warning(f"Candle fetch error ({symbol}): {e}")
            return None

        if not candles:
            logger.warning(f"{symbol} candles: Empty data returned.")
            return None

        df = pd.DataFrame(candles)
        if not df.empty:
            df['time'] = pd.to_datetime(df['time'])
            df = df.sort_values('time')
            return df

        logger.warning(f"{symbol} candles: Empty DataFrame.")
        return None

    async def get_symbol_price(self, symbol: str) -> Optional[dict]:
        """Одоогийн bid/ask үнэ авах."""
        try:
            if not self.connection:
                return None
            return await self.connection.get_symbol_price(symbol)
        except Exception as e:
            logger.warning(f"Price error ({symbol}): {e}")
            return None

    async def get_account_information(self) -> Optional[dict]:
        """Account мэдээлэл (balance, equity г.м.) авах."""
        try:
            if not self.connection:
                return None
            for _ in range(2):
                try:
                    return await asyncio.wait_for(
                        self.connection.get_account_information(),
                        timeout=15
                    )
                except Exception:
                    await asyncio.sleep(1)

            # Re-sync оролдлого
            try:
                logger.info("Account Info: Re-syncing connection...")
                await asyncio.wait_for(self.connection.wait_synchronized(), timeout=15)
                return await asyncio.wait_for(
                    self.connection.get_account_information(),
                    timeout=10
                )
            except Exception:
                pass
            return None
        except Exception as e:
            logger.error(f"Account info error: {e}")
            return None

    async def open_order(self, symbol: str, order_type: str, volume: float,
                         sl: Optional[float] = None, tp: Optional[float] = None) -> Optional[dict]:
        """Market order нээх (BUY/SELL)."""
        try:
            logger.info(f"Opening {order_type} order for {symbol} (Volume: {volume})...")
            if order_type.upper() == 'BUY':
                result = await self.connection.create_market_buy_order(symbol, volume, sl, tp)
            else:
                result = await self.connection.create_market_sell_order(symbol, volume, sl, tp)
            logger.info(f"Order executed: {result}")
            return result
        except Exception as e:
            logger.error(f"Order error: {e}")
            return None

    async def get_positions(self, symbol: Optional[str] = None) -> List[dict]:
        """Нээлттэй position-ууд авах."""
        try:
            if not self.connection:
                return []
            positions = await self.connection.get_positions()
            if symbol:
                return [p for p in positions if p['symbol'] == symbol]
            return positions
        except Exception as e:
            logger.error(f"Positions error: {e}")
            return []

    async def modify_position(self, position_id: str, sl: Optional[float], tp: Optional[float]) -> Optional[dict]:
        """SL/TP өөрчлөх."""
        try:
            logger.info(f"Modifying position {position_id} with SL: {sl}, TP: {tp}...")
            return await self.connection.modify_position(position_id, sl, tp)
        except Exception as e:
            logger.error(f"Modify position error: {e}")
            return None

    async def close_all_positions(self, symbol: Optional[str] = None) -> None:
        """Position-ууд хаах."""
        try:
            positions = await self.connection.get_positions()
            for pos in positions:
                if symbol is None or pos['symbol'] == symbol:
                    await self.connection.close_position(pos['id'])
            logger.info("Requested positions closed.")
        except Exception as e:
            logger.error(f"Close positions error: {e}")

    async def get_historical_trades(self, limit: int = 50) -> List[dict]:
        """Түүхэн trade/deal мэдээлэл авах."""
        try:
            if not self.connection:
                return []

            start_date = datetime.now() - timedelta(days=7)
            end_date = datetime.now()
            deals = await self.connection.get_deals_by_time_range(start_date, end_date)

            if not deals:
                return []

            # MetaAPI list эсвэл dict буцааж болно
            if isinstance(deals, dict):
                data = deals.get('deals', [])
            elif isinstance(deals, list):
                data = deals
            else:
                return []

            if not isinstance(data, list):
                return []

            valid_deals = [d for d in data if isinstance(d, dict) and 'time' in d]
            valid_deals.sort(key=lambda x: x.get('time', ''), reverse=True)
            return valid_deals[:limit]
        except Exception as e:
            logger.error(f"History error: {e}")
            return []
