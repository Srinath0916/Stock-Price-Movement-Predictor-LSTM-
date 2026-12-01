# Frontend-Backend Connection Guide

## Current Deployment Status

- **Backend (Render):** https://stocksense-api-qwl7.onrender.com
- **Frontend (Vercel):** https://stock-price-movement-predictor-lstm.vercel.app

## Connection Setup

### 1. Configure Backend CORS on Render

Your backend needs to allow requests from your Vercel frontend URL.

#### Steps to Configure on Render:

1. Go to your Render dashboard: https://dashboard.render.com
2. Select your backend service: `stocksense-api-qwl7`
3. Click on **Environment** in the left sidebar
4. Add or update the following environment variable:

```
Key: FRONTEND_URL
Value: https://stock-price-movement-predictor-lstm.vercel.app
```

5. Click **Save Changes**
6. Render will automatically redeploy your backend with the new CORS configuration

**Important:** If you have multiple frontend URLs (staging, production, etc.), separate them with commas:
```
FRONTEND_URL=https://stock-price-movement-predictor-lstm.vercel.app,https://your-staging-url.vercel.app
```

#### Additional Required Environment Variables on Render:

Make sure these are also set:

```
ENVIRONMENT=production
JWT_SECRET_KEY=<generate a secure random string - see below>
DATABASE_PATH=/opt/render/project/data/stocksense.db
PORT=8000
```

To generate a secure JWT secret key, run locally:
```bash
python -c "import secrets; print(secrets.token_urlsafe(48))"
```

Then copy the output and set it as `JWT_SECRET_KEY` on Render.

---

### 2. Verify Frontend Configuration (Already Done ✓)

Your frontend is already configured correctly with `vercel.json`:

```json
{
  "rewrites": [
    {
      "source": "/api/:path*",
      "destination": "https://stocksense-api-qwl7.onrender.com/api/:path*"
    }
  ]
}
```

This proxies all `/api/*` requests from your frontend to your Render backend.

---

### 3. Test the Connection

After configuring the `FRONTEND_URL` on Render and waiting for the redeploy to complete:

1. Open your frontend: https://stock-price-movement-predictor-lstm.vercel.app
2. Open browser Developer Tools (F12)
3. Go to the **Console** tab
4. Check for any CORS errors
5. Go to the **Network** tab
6. Try to interact with the app (search for a stock, view predictions, etc.)
7. Look for API calls to `/api/*` endpoints
8. Click on any API call and check:
   - **Status:** Should be `200 OK` (not `403 Forbidden` or `0`)
   - **Response:** Should contain actual data
   - **Headers:** Look for `Access-Control-Allow-Origin` header

---

### 4. Common Issues and Solutions

#### Issue: CORS Error in Browser Console

**Error Message:**
```
Access to fetch at 'https://stocksense-api-qwl7.onrender.com/api/...' 
from origin 'https://stock-price-movement-predictor-lstm.vercel.app' 
has been blocked by CORS policy
```

**Solution:**
- Verify `FRONTEND_URL` is set correctly on Render (no trailing slash)
- Wait for Render to complete redeployment
- Clear browser cache and hard refresh (Ctrl+Shift+R or Cmd+Shift+R)

---

#### Issue: Backend Returns 503 or 404

**Possible Causes:**
1. Backend service is sleeping (Render free tier spins down after inactivity)
2. Backend failed to start
3. Missing model files or data

**Solution:**
1. Check Render logs for startup errors
2. Verify all required files are deployed (models, data)
3. First request might take 30-60 seconds to wake up the service

---

#### Issue: JWT Authentication Fails

**Error:** 401 Unauthorized or Invalid token

**Solution:**
1. Ensure `JWT_SECRET_KEY` is set on Render
2. The key must be at least 32 characters
3. Don't use the same key for local development and production

---

### 5. Environment-Specific Configuration

#### Local Development
```bash
# .env file (not committed)
ENVIRONMENT=development
FRONTEND_URL=http://localhost:5173
JWT_SECRET_KEY=dev-only-insecure-key-change-in-production
DATABASE_PATH=data/stocksense.db
```

#### Render Production
```bash
ENVIRONMENT=production
FRONTEND_URL=https://stock-price-movement-predictor-lstm.vercel.app
JWT_SECRET_KEY=<secure-random-48-char-string>
DATABASE_PATH=/opt/render/project/data/stocksense.db
PORT=8000
```

---

### 6. Verify Backend Health

Before testing the full app, verify the backend is running:

**Health Check Endpoint:**
```bash
curl https://stocksense-api-qwl7.onrender.com/api/health
```

**Expected Response:**
```json
{
  "status": "online",
  "model_loaded": true,
  "model_version": "lstm_v1_baseline",
  "device": "cpu",
  "available_tickers": 472,
  "live_market_provider": "Yahoo Finance (yfinance)",
  "market_status": "Pre-Market Open",
  "indices_cached": true
}
```

If this returns an error, your backend has deployment issues unrelated to CORS.

---

### 7. Update Frontend Environment Variables (Optional)

If you want to make the backend URL configurable for different environments:

#### Create `.env.production` in frontend:
```bash
VITE_API_URL=https://stocksense-api-qwl7.onrender.com
```

Then update your Vercel deployment settings:
1. Go to Vercel dashboard
2. Select your project
3. Go to **Settings** → **Environment Variables**
4. Add:
   - Key: `VITE_API_URL`
   - Value: `https://stocksense-api-qwl7.onrender.com`
   - Environment: Production

However, since you're using `vercel.json` rewrites, this is optional.

---

## Quick Checklist

- [ ] Set `FRONTEND_URL` on Render to your Vercel URL
- [ ] Set `JWT_SECRET_KEY` on Render (secure random string)
- [ ] Set `ENVIRONMENT=production` on Render
- [ ] Wait for Render redeployment to complete
- [ ] Test backend health endpoint
- [ ] Open frontend and check browser console for errors
- [ ] Test a prediction or stock lookup
- [ ] Check Network tab for successful API calls

---

## Testing Commands

### Test Backend Directly (bypassing frontend):
```bash
# Health check
curl https://stocksense-api-qwl7.onrender.com/api/health

# Get available tickers
curl https://stocksense-api-qwl7.onrender.com/api/tickers

# Get prediction for AAPL
curl -X POST https://stocksense-api-qwl7.onrender.com/api/predict \
  -H "Content-Type: application/json" \
  -d '{"ticker": "AAPL", "threshold": 0.5, "use_live_market_data": true}'
```

### Test Through Frontend Proxy (from local terminal):
```bash
# This should work once CORS is configured
curl https://stock-price-movement-predictor-lstm.vercel.app/api/health
```

---

## Need Help?

If issues persist after following these steps:

1. Check Render logs for backend errors
2. Check Vercel deployment logs
3. Use browser DevTools Network tab to see exact error responses
4. Verify all environment variables are saved and service has redeployed

---

**Last Updated:** December 2024
