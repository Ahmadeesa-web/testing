import requests

def test_manual_login():
    url = "http://localhost:8000/api/auth/login"
    payload = {
        "email": "admin@chemerp.com",
        "password": "admin123"
    }
    try:
        r = requests.post(url, json=payload)
        print(f"Status Code: {r.status_code}")
        print(f"Response: {r.json()}")
    except Exception as e:
        print(f"Request failed: {e}")

if __name__ == "__main__":
    test_manual_login()
