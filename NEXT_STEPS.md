# Next Steps to Complete Frontend-Backend Connection

## ✅ What's Been Done

1. **Created `vercel.json`** - Configured proxy rules to forward `/api/*` requests to your Render backend
2. **Pushed to GitHub** - The configuration is now in your repository
3. **Created connection test script** - You can verify the connection anytime
4. **Created deployment guide** - Comprehensive instructions for troubleshooting

## 🚀 Required Actions (In Order)

### Step 1: Configure CORS on Render Backend

Your backend needs to allow requests from your Vercel frontend URL.

**Go to Render Dashboard:**
1. Visit: https://dashboard.render.com
2. Select your service: **stocksense-api-qwl7**
3. Click **Environment** in the left sidebar
4. Add/Update this environment variable:

```
Key: FRONTEND_URL
Value: https://stock-price-movement-predictor-lstm.vercel.app
```

5. Click **Save Changes**
6. Wait for automatic redeployment (2-3 minutes)

**Also verify these variables are set:**
- `ENVIRONMENT` = `production`
- `JWT_SECRET_KEY` = (generate one if missing - see below)
- `PORT` = `8000`

**Generate JWT Secret (if needed):**
```bash
python -c "import secrets; print(secrets.token_urlsafe(48))"
```

---

### Step 2: Redeploy Vercel Frontend

Since `vercel.json` wasn't previously deployed, you need to trigger a new deployment.

**Option A: Automatic (if Vercel is connected to GitHub)**
- Vercel should automatically detect the new commit and redeploy
- Check: https://vercel.com/dashboard (look for new deployment)
- Wait for deployment to complete (usually 1-2 minutes)

**Option B: Manual Deployment**
If automatic deployment doesn't trigger:
1. Go to your Vercel dashboard
2. Select your project: **stock-price-movement-predictor-lstm**
3. Click **Deployments** tab
4. Click **Redeploy** on the latest deployment
5. Or: Go to **Settings** → **Git** and click **Deploy Hook** to trigger new deployment

---

### Step 3: Verify Connection

After both services have redeployed, run the test script:

```bash
cd /Users/srinathrao/stock-price-movement-predictor
source .venv/bin/activate
python test_deployment_connection.py
```

**Expected Result:**
```
✅ PASS - backend_health
✅ PASS - backend_tickers
✅ PASS - backend_predict
✅ PASS - frontend_health
✅ PASS - frontend_tickers

Results: 5/5 tests passed
🎉 All tests passed! Your frontend and backend are properly connected.
```

---

### Step 4: Test in Browser

1. Open: https://stock-price-movement-predictor-lstm.vercel.app
2. Open Browser Developer Tools (F12)
3. Go to **Console** tab - check for errors
4. Go to **Network** tab
5. Try searching for a stock (e.g., "AAPL")
6. Check Network tab for `/api/predict` or `/api/historical/AAPL` calls
7. Verify they return `200 OK` status (not 404 or CORS errors)

---

## 🔍 Troubleshooting

### If frontend still shows 404 errors:

**Check Vercel Deployment:**
```bash
# Check if vercel.json is in the deployment
# Go to Vercel dashboard → Deployments → Click latest → Browse files
# Look for: vercel.json in the file list
```

If `vercel.json` is missing from deployment:
- Ensure the file is in `/frontend/vercel.json` (not in root)
- Check `.gitignore` doesn't exclude `vercel.json`
- Try manual redeploy from Vercel dashboard

### If you see CORS errors in browser:

```
Access to fetch at '...' has been blocked by CORS policy
```

**Solution:**
1. Verify `FRONTEND_URL` is set correctly on Render (no trailing slash)
2. Check Render logs for CORS configuration confirmation
3. Clear browser cache (Ctrl+Shift+R or Cmd+Shift+R)
4. Wait 2-3 minutes for Render service to fully restart

### Backend shows 503 or takes too long:

Render free tier spins down after 15 minutes of inactivity. First request can take 30-60 seconds.

**Solution:** Just wait and retry. Subsequent requests will be fast.

---

## 📊 Current Test Results

As of last test run:

| Test | Status | Notes |
|------|--------|-------|
| Backend Health (Direct) | ✅ PASS | Backend is running correctly |
| Backend Tickers (Direct) | ✅ PASS | API endpoints working |
| Backend Predict (Direct) | ✅ PASS | ML model is loaded and working |
| Frontend → Backend Health | ❌ FAIL | Waiting for Vercel redeploy |
| Frontend → Backend Tickers | ❌ FAIL | Waiting for Vercel redeploy |

**Backend is working perfectly!** We just need to complete the deployment steps above.

---

## 📝 Configuration Summary

### Backend (Render)
- **URL:** https://stocksense-api-qwl7.onrender.com
- **Required Env Vars:**
  - `FRONTEND_URL=https://stock-price-movement-predictor-lstm.vercel.app`
  - `ENVIRONMENT=production`
  - `JWT_SECRET_KEY=<secure-random-string>`
  - `PORT=8000`

### Frontend (Vercel)
- **URL:** https://stock-price-movement-predictor-lstm.vercel.app
- **Required Files:**
  - `frontend/vercel.json` ✅ (pushed to GitHub)
- **Config:** Proxies `/api/*` → Render backend

---

## ✅ Quick Checklist

- [ ] Set `FRONTEND_URL` on Render
- [ ] Set `JWT_SECRET_KEY` on Render (if missing)
- [ ] Wait for Render to redeploy
- [ ] Verify Vercel auto-deployed the new commit
- [ ] Run `python test_deployment_connection.py`
- [ ] Test in browser with DevTools open
- [ ] Check for 200 OK status on API calls

---

## 📚 Reference Documents

- **Detailed Setup:** `DEPLOYMENT_CONNECTION_GUIDE.md`
- **Test Script:** `test_deployment_connection.py`
- **Backend Code:** `src/api/app.py` (CORS configuration)
- **Frontend Config:** `frontend/vercel.json` (proxy rules)

---

**Need Help?**

If issues persist:
1. Check Render logs: https://dashboard.render.com → Select service → Logs
2. Check Vercel logs: https://vercel.com/dashboard → Select project → Deployments → View logs
3. Run test script and share output
4. Check browser DevTools Network tab for detailed error messages

---

**Last Updated:** December 1, 2024
