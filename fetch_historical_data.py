import asyncio
import os
import pandas as pd
from datetime import datetime, timedelta
from mt5_interface import MT5Interface
from dotenv import load_dotenv

async def fetch_one_year_data():
    load_dotenv(override=True)
    symbol = os.getenv('SYMBOL', 'XAUUSD.s')
    timeframe = '1h'
    
    interface = MT5Interface()
    print(f"Connecting to MetaAPI to fetch {symbol} history...")
    
    if not await interface.connect():
        print("Failed to connect.")
        return

    # Calculate time range
    start_time = datetime.now() - timedelta(days=365)
    
    print(f"Fetching candles starting from {start_time}...")
    
    try:
        # Use start_time and a large enough limit for 1 year of 1h candles
        candles = await interface.account.get_historical_candles(symbol, timeframe, start_time=start_time, limit=10000)
        
        if not candles:
            print("No candles fetched.")
            return
            
        df = pd.DataFrame(candles)
        df['time'] = pd.to_datetime(df['time'])
        df = df.sort_values('time')
        
        output_file = f'{symbol}_1y_history.csv'
        df.to_csv(output_file, index=False)
        print(f"Successfully saved {len(df)} candles to {output_file}")
        
    except Exception as e:
        print(f"Error fetching history: {e}")
    finally:
        if interface.api:
            await interface.api.close()

if __name__ == "__main__":
    asyncio.run(fetch_one_year_data())
