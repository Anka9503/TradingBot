import asyncio
import os
from metaapi_cloud_sdk import MetaApi
from dotenv import load_dotenv

async def inspect():
    load_dotenv(override=True)
    token = os.getenv('META_API_TOKEN')
    account_id = os.getenv('META_API_ACCOUNT_ID')
    
    api = MetaApi(token)
    try:
        account = await api.metatrader_account_api.get_account(account_id)
        connection = account.get_rpc_connection()
        await connection.connect()
        
        print("\n=== RPC Connection Methods ===")
        for m in sorted(dir(connection)):
            if not m.startswith('_'):
                print(m)
                
    except Exception as e:
        print(f"Error: {e}")
    finally:
        pass

if __name__ == "__main__":
    asyncio.run(inspect())
