import requests

def test_me_api():
    base_url = "http://localhost:8000/api"
    
    # Login first
    payload = {"email": "admin@chemerp.com", "password": "admin123"}
    r = requests.post(f"{base_url}/auth/login", json=payload)
    if r.status_code != 200:
        print(f"Login failed: {r.status_code}")
        return
        
    token = r.json().get("access_token")
    print(f"Token: {token[:20]}...")
    
    # Call /me
    headers = {"Authorization": f"Bearer {token}"}
    r_me = requests.get(f"{base_url}/auth/me", headers=headers)
    print(f"Me Status Code: {r_me.status_code}")
    print(f"Me Response: {r_me.text}")

if __name__ == "__main__":
    test_me_api()
