import asyncio
import os
from mt5_interface import MT5Interface

async def test_btc():
    interface = MT5Interface()
    if await interface.connect():
        print("Checking BTCUSD...")
        candles = await interface.get_latest_candles('BTCUSD', '1h', 1)
        if candles is not None:
            print(f"BTCUSD is VALID. Latest close: {candles.iloc[-1]['close']}")
        else:
            print("BTCUSD is INVALID or fetch failed.")
        
        print("\nChecking BTCUSD.s...")
        candles_s = await interface.get_latest_candles('BTCUSD.s', '1h', 1)
        if candles_s is not None:
            print(f"BTCUSD.s is VALID. Latest close: {candles_s.iloc[-1]['close']}")
        else:
            print("BTCUSD.s is INVALID or fetch failed.")

if __name__ == "__main__":
    asyncio.run(test_btc())
