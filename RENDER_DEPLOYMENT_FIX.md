# Render Deployment Fix Guide - 502 Bad Gateway

## Problem Diagnosis

Your Render backend is returning **502 Bad Gateway** errors, which means the service is failing to start properly. This is likely because:

1. ✅ **Model files are present** (best_lstm_model.pt, scaler.joblib are tracked in git)
2. ❌ **Data files are missing** - `SP500_Targeted_Data.parquet` (197MB) is excluded by `.gitignore`
3. ❌ **Service might be crashing on startup** due to missing data files

## Solution Options

### Option 1: Use Git LFS (Large File Storage) - RECOMMENDED

Git LFS allows you to track large files in git without bloating the repository.

#### Steps:

1. **Install Git LFS locally** (if not already installed):
   ```bash
   # macOS
   brew install git-lfs
   
   # Initialize in your repo
   cd /Users/srinathrao/stock-price-movement-predictor
   git lfs install
   ```

2. **Track the large data file with LFS**:
   ```bash
   # Update .gitignore to allow the parquet file
   # Remove this line from .gitignore: data/processed/*.parquet
   
   # Track it with LFS instead
   git lfs track "data/processed/SP500_Targeted_Data.parquet"
   
   # This creates/updates .gitattributes
   git add .gitattributes
   ```

3. **Add and commit the data file**:
   ```bash
   git add data/processed/SP500_Targeted_Data.parquet
   git commit -m "Add data file via Git LFS"
   git push origin main
   ```

4. **Configure Render to use LFS**:
   - Go to Render dashboard
   - Select your service
   - Settings → Build & Deploy
   - Build Command should be: `pip install -r requirements.txt`
   - Render automatically supports Git LFS

---

### Option 2: Store Data File Externally - SIMPLER FOR NOW

Upload the data file to a file hosting service and download it during Render startup.

#### Steps:

1. **Upload the file to cloud storage**:
   - Option A: Google Drive (make publicly accessible)
   - Option B: Dropbox (create public link)
   - Option C: GitHub Release (attach as release asset)
   - Option D: AWS S3, Cloudflare R2 (free tiers available)

2. **Create a startup script**:

   Create `scripts/download_data.sh`:
   ```bash
   #!/bin/bash
   
   DATA_DIR="data/processed"
   DATA_FILE="$DATA_DIR/SP500_Targeted_Data.parquet"
   
   if [ ! -f "$DATA_FILE" ]; then
       echo "Downloading data file..."
       mkdir -p "$DATA_DIR"
       
       # Replace with your actual file URL
       curl -L -o "$DATA_FILE" "YOUR_PUBLIC_DATA_FILE_URL"
       
       echo "Data file downloaded successfully"
   else
       echo "Data file already exists"
   fi
   ```

3. **Update Render build command**:
   - Go to Render dashboard → Settings
   - Build Command:
     ```bash
     chmod +x scripts/download_data.sh && ./scripts/download_data.sh && pip install -r requirements.txt
     ```

---

### Option 3: Use Render Persistent Disk (For Paid Plans)

If you have a paid Render plan, you can use persistent disks to store large files.

---

## Immediate Workaround: Reduce Data Size

For testing purposes, create a smaller data subset:

```python
# Run locally to create smaller test dataset
import pandas as pd

# Load full data
df = pd.read_parquet('data/processed/SP500_Targeted_Data.parquet')

# Keep only last 2 years of data for testing (much smaller)
df_recent = df[df['Date'] >= '2024-01-01']

# Save smaller version
df_recent.to_parquet('data/processed/SP500_Targeted_Data_small.parquet', 
                     compression='snappy', index=False)

print(f"Original size: {len(df):,} rows")
print(f"Reduced size: {len(df_recent):,} rows")
```

Then:
1. Remove `data/processed/*.parquet` from `.gitignore`
2. Add the smaller file: `git add data/processed/SP500_Targeted_Data_small.parquet`
3. Update `src/api/services.py` to use the smaller file for initial testing
4. Commit and push

---

## Check Render Logs for Actual Error

The most important step: **Check what's actually failing on Render**.

1. Go to: https://dashboard.render.com
2. Select service: `stocksense-api-qwl7`
3. Click **Logs** tab
4. Look for:
   - `FileNotFoundError` - Missing data files
   - `MemoryError` - Not enough RAM (free tier has 512MB limit)
   - `ModuleNotFoundError` - Missing dependencies
   - `RuntimeError` - PyTorch/model loading issues

**Common error patterns:**

```
FileNotFoundError: [Errno 2] No such file or directory: 'data/processed/SP500_Targeted_Data.parquet'
→ Solution: Use Option 1 or 2 above

MemoryError: Cannot allocate memory
→ Solution: Reduce data size or upgrade to paid plan

ModuleNotFoundError: No module named 'yfinance'
→ Solution: Check requirements.txt is complete
```

---

## Quick Test: Minimal Service Check

Create a simplified health-only version to verify Render deployment works:

Create `src/api/app_minimal.py`:
```python
from fastapi import FastAPI

app = FastAPI(title="StockSense Minimal Health Check")

@app.get("/")
def root():
    return {"status": "online", "message": "Minimal service running"}

@app.get("/api/health")
def health():
    return {"status": "healthy", "version": "minimal-test"}
```

Then in Render:
- Change Start Command to: `uvicorn src.api.app_minimal:app --host 0.0.0.0 --port $PORT`
- If this works, the issue is with data/model loading in the full app

---

## Recommended Action Plan (In Order)

### Step 1: Check Render Logs (DO THIS FIRST!)
```
1. Go to Render dashboard
2. Click Logs
3. Find the actual error message
4. This tells you exactly what's wrong
```

### Step 2: Based on Log Errors:

**If you see `FileNotFoundError` for parquet file:**
→ Use Option 2 (external hosting) for quick fix

**If you see `MemoryError`:**
→ Create smaller data subset (Immediate Workaround section)

**If you see `ModuleNotFoundError`:**
→ Check and update requirements.txt

**If service starts but crashes later:**
→ Check environment variables are set correctly

### Step 3: Set Required Environment Variables

Verify these are set on Render:
```
ENVIRONMENT=production
FRONTEND_URL=https://stock-price-movement-predictor-lstm.vercel.app
JWT_SECRET_KEY=<secure-random-string>
PORT=8000
DATABASE_PATH=/opt/render/project/data/stocksense.db
```

### Step 4: Monitor Startup

Render free tier can take 2-3 minutes to start and uses up to 512MB RAM.

---

## Testing Commands After Fix

Once deployed:

```bash
# Test health endpoint
curl https://stocksense-api-qwl7.onrender.com/api/health

# Should return:
# {"status": "online", "model_loaded": true, ...}

# If still 502, wait 60 seconds for cold start, then retry
```

---

## Alternative: Use Frontend-Only Mode Temporarily

Modify your frontend to work without backend for demo purposes:

1. Use mock/static data for predictions
2. Remove backend API calls temporarily
3. Add "Demo Mode" banner
4. This lets you show the UI while fixing backend

---

## Need More Help?

Share your Render logs (last 50 lines) to diagnose the exact issue:

```bash
# From Render dashboard:
# Logs tab → Copy last 50-100 lines of error messages
```

The logs will show exactly why the service is failing to start.

---

**Next Steps:**
1. ✅ Check Render logs immediately
2. ⏳ Implement appropriate solution based on error
3. ⏳ Test connection with test script
4. ⏳ Verify frontend works

