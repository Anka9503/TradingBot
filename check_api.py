import requests
import json

def check_api():
    try:
        status = requests.get("http://localhost:8000/status").json()
        account = requests.get("http://localhost:8000/account").json()
        positions = requests.get("http://localhost:8000/positions").json()
        
        print("API Status Check:")
        print(f"Status: {json.dumps(status, indent=2)}")
        print(f"Account: {json.dumps(account, indent=2)}")
        print(f"Positions Count: {len(positions)}")
    except Exception as e:
        print(f"API Check Failed: {e}")

if __name__ == "__main__":
    check_api()
