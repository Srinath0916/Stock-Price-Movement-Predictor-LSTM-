#!/usr/bin/env python3
"""
Test script to verify backend-frontend connection for deployed services.
Tests both direct backend access and frontend proxy routes.
"""

import json
import sys
from typing import Dict, Any

try:
    import requests
except ImportError:
    print("⚠️  Installing required package: requests")
    import subprocess
    subprocess.check_call([sys.executable, "-m", "pip", "install", "requests"])
    import requests


BACKEND_URL = "https://stocksense-api-qwl7.onrender.com"
FRONTEND_URL = "https://stock-price-movement-predictor-lstm.vercel.app"


def test_endpoint(url: str, description: str, method: str = "GET", json_data: Dict[str, Any] = None) -> bool:
    """Test a single endpoint and report results."""
    print(f"\n{'='*80}")
    print(f"Testing: {description}")
    print(f"URL: {url}")
    print(f"Method: {method}")
    
    try:
        if method == "GET":
            response = requests.get(url, timeout=30)
        elif method == "POST":
            response = requests.post(url, json=json_data, timeout=30)
        else:
            print(f"❌ Unsupported method: {method}")
            return False
        
        print(f"Status Code: {response.status_code}")
        
        # Print response headers (useful for debugging CORS)
        print(f"\nResponse Headers:")
        for key, value in response.headers.items():
            if key.lower() in ['access-control-allow-origin', 'access-control-allow-credentials', 'content-type']:
                print(f"  {key}: {value}")
        
        if response.status_code == 200:
            try:
                data = response.json()
                print(f"\n✅ SUCCESS")
                print(f"Response Preview: {json.dumps(data, indent=2)[:500]}...")
                return True
            except json.JSONDecodeError:
                print(f"\n⚠️  Response is not JSON: {response.text[:200]}")
                return False
        else:
            print(f"\n❌ FAILED")
            print(f"Response: {response.text[:500]}")
            return False
            
    except requests.exceptions.Timeout:
        print(f"❌ TIMEOUT - Request took longer than 30 seconds")
        print(f"   This might be normal for Render free tier (cold start can take 30-60s)")
        return False
    except requests.exceptions.ConnectionError as e:
        print(f"❌ CONNECTION ERROR: {e}")
        return False
    except Exception as e:
        print(f"❌ ERROR: {e}")
        return False


def main():
    """Run all connection tests."""
    print("="*80)
    print("STOCKSENSE AI - DEPLOYMENT CONNECTION TEST")
    print("="*80)
    print(f"\nBackend URL: {BACKEND_URL}")
    print(f"Frontend URL: {FRONTEND_URL}")
    
    results = {}
    
    # Test 1: Direct backend health check
    results["backend_health"] = test_endpoint(
        f"{BACKEND_URL}/api/health",
        "Backend Health Check (Direct)",
        method="GET"
    )
    
    # Test 2: Direct backend tickers list
    results["backend_tickers"] = test_endpoint(
        f"{BACKEND_URL}/api/tickers",
        "Backend Tickers List (Direct)",
        method="GET"
    )
    
    # Test 3: Direct backend prediction
    results["backend_predict"] = test_endpoint(
        f"{BACKEND_URL}/api/predict",
        "Backend Prediction (Direct POST)",
        method="POST",
        json_data={"ticker": "AAPL", "threshold": 0.5, "use_live_market_data": True}
    )
    
    # Test 4: Frontend proxy to health check
    results["frontend_health"] = test_endpoint(
        f"{FRONTEND_URL}/api/health",
        "Frontend Proxy → Backend Health Check",
        method="GET"
    )
    
    # Test 5: Frontend proxy to tickers
    results["frontend_tickers"] = test_endpoint(
        f"{FRONTEND_URL}/api/tickers",
        "Frontend Proxy → Backend Tickers",
        method="GET"
    )
    
    # Print Summary
    print("\n" + "="*80)
    print("TEST SUMMARY")
    print("="*80)
    
    total_tests = len(results)
    passed_tests = sum(1 for v in results.values() if v)
    
    for test_name, passed in results.items():
        status = "✅ PASS" if passed else "❌ FAIL"
        print(f"{status} - {test_name}")
    
    print("\n" + "="*80)
    print(f"Results: {passed_tests}/{total_tests} tests passed")
    print("="*80)
    
    if passed_tests == total_tests:
        print("\n🎉 All tests passed! Your frontend and backend are properly connected.")
        return 0
    elif results.get("backend_health") and results.get("backend_tickers"):
        if not results.get("frontend_health"):
            print("\n⚠️  Backend works directly but frontend proxy fails.")
            print("   Possible issues:")
            print("   1. Vercel rewrites not configured correctly")
            print("   2. CORS not configured on backend for frontend URL")
            print("   3. Check FRONTEND_URL environment variable on Render")
        else:
            print("\n⚠️  Some tests failed. Check the detailed output above.")
        return 1
    else:
        print("\n❌ Backend is not responding correctly.")
        print("   Possible issues:")
        print("   1. Backend service is down or starting up (Render cold start)")
        print("   2. Missing required files (models, data)")
        print("   3. Configuration errors (check Render logs)")
        return 1


if __name__ == "__main__":
    sys.exit(main())
