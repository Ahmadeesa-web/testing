import requests

def test_dashboard_flow():
    base_url = "http://localhost:8000/api"
    
    # 1. Login
    payload = {"email": "admin@chemerp.com", "password": "admin123"}
    print(f"Logging in with {payload['email']}...")
    r = requests.post(f"{base_url}/auth/login", json=payload)
    if r.status_code != 200:
        print(f"Login failed: {r.status_code} - {r.text}")
        return
        
    data = r.json()
    token = data.get("access_token")
    user = data.get("user")
    print(f"Login success! Role: {user['role']}")
    
    headers = {"Authorization": f"Bearer {token}"}
    
    # 2. Call /auth/me
    print("Testing /auth/me...")
    r_me = requests.get(f"{base_url}/auth/me", headers=headers)
    print(f"  Status: {r_me.status_code}")
    
    # 3. Call /finance/dashboard/
    print("Testing /finance/dashboard/...")
    r_ds = requests.get(f"{base_url}/finance/dashboard/", headers=headers)
    print(f"  Status: {r_ds.status_code}")
    if r_ds.status_code != 200:
        print(f"  Error: {r_ds.text}")
        
    # 4. Call /finance/charts/monthly
    print("Testing /finance/charts/monthly...")
    r_ch = requests.get(f"{base_url}/finance/charts/monthly?year=2026", headers=headers)
    print(f"  Status: {r_ch.status_code}")
    if r_ch.status_code != 200:
        print(f"  Error: {r_ch.text}")

if __name__ == "__main__":
    test_dashboard_flow()
