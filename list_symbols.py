import asyncio
import os
from metaapi_cloud_sdk import MetaApi
from dotenv import load_dotenv

async def list_symbols():
    load_dotenv()
    token = os.getenv('META_API_TOKEN')
    account_id = os.getenv('META_API_ACCOUNT_ID')
    
    print(f"Listing symbols for account: {account_id}")
    api = MetaApi(token)
    
    try:
        account = await api.metatrader_account_api.get_account(account_id)
        await account.wait_connected()
        
        connection = account.get_rpc_connection()
        await connection.connect()
        await connection.wait_synchronized()
        
        symbols = await connection.get_symbols()
        print(f"\nFound {len(symbols)} symbols. Top 20 symbols:")
        for s in symbols[:20]:
            print(f"- {s}")
            
        # specifically look for gold
        gold_symbols = [s for s in symbols if 'XAU' in s.upper() or 'GOLD' in s.upper()]
        print(f"\nGold related symbols: {gold_symbols}")
        
    except Exception as e:
        print(f"Listing symbols failed: {e}")
    finally:
        await api.close()

if __name__ == "__main__":
    asyncio.run(list_symbols())
