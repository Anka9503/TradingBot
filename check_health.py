import asyncio
import os
from metaapi_cloud_sdk import MetaApi
from dotenv import load_dotenv

async def check_account_health():
    load_dotenv(override=True)
    token = os.getenv('META_API_TOKEN')
    account_id = os.getenv('META_API_ACCOUNT_ID')
    
    print(f"Checking health for account: {account_id}")
    api = MetaApi(token)
    
    try:
        account = await api.metatrader_account_api.get_account(account_id)
        print(f"Account State: {account.state}")
        print(f"Connection Status: {account.connection_status}")
        
        if account.state != 'DEPLOYED':
            print("Account is not deployed. Attempting deployment...")
            await account.deploy()
            await account.wait_connected()
        
        print("Waiting for synchronization...")
        connection = account.get_rpc_connection()
        await connection.connect()
        await connection.wait_synchronized()
        print("Connected and Synchronized successfully.")
        
        # Check broker connection specifically
        info = await connection.get_account_information()
        print(f"Broker connection confirmed. Account Name: {info.get('name')}")
        
    except Exception as e:
        print(f"Health check failed: {e}")
    finally:
        # api.close() might return None, so we don't await it if it's not a coroutine
        close_res = api.close()
        if asyncio.iscoroutine(close_res):
            await close_res

if __name__ == "__main__":
    asyncio.run(check_account_health())
