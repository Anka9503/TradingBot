import asyncio
import os
from metaapi_cloud_sdk import MetaApi
from dotenv import load_dotenv
import pandas as pd

async def test_historical_candles():
    load_dotenv(override=True)
    token = os.getenv('META_API_TOKEN')
    account_id = os.getenv('META_API_ACCOUNT_ID')
    symbol = os.getenv('SYMBOL', 'XAUUSD.s')
    
    api = MetaApi(token)
    try:
        account = await api.metatrader_account_api.get_account(account_id)
        await account.wait_connected()
        
        print(f"Fetching candles for {symbol} via account.get_historical_candles...")
        # get_historical_candles(symbol, timeframe, startTime=None, limit=None)
        candles = await account.get_historical_candles(symbol, '1h', limit=10)
        
        print(f"Fetched {len(candles)} candles.")
        if candles:
            print("First candle sample:", candles[0])
                
    except Exception as e:
        print(f"Test failed: {e}")
    finally:
        pass

if __name__ == "__main__":
    asyncio.run(test_historical_candles())
