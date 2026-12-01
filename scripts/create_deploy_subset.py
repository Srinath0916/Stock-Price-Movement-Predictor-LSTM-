#!/usr/bin/env python3
"""
Create a smaller data subset for Render deployment.
Reduces the 197MB parquet file to a manageable size for free-tier hosting.
"""

from pathlib import Path
import sys

PROJECT_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(PROJECT_ROOT))

import pandas as pd
from datetime import datetime


def create_deployment_subset():
    """Create smaller data subset for deployment."""
    
    data_dir = PROJECT_ROOT / "data" / "processed"
    input_file = data_dir / "SP500_Targeted_Data.parquet"
    output_file = data_dir / "SP500_Targeted_Data_deploy.parquet"
    
    print("="*80)
    print("CREATING DEPLOYMENT DATA SUBSET")
    print("="*80)
    
    if not input_file.exists():
        print(f"❌ Error: Input file not found: {input_file}")
        print("Run data processing pipeline first to generate the file.")
        return False
    
    print(f"\n📂 Loading full dataset from: {input_file}")
    df = pd.read_parquet(input_file)
    
    file_size_mb = input_file.stat().st_size / (1024 * 1024)
    print(f"   Original size: {file_size_mb:.1f} MB ({len(df):,} rows)")
    print(f"   Date range: {df['Date'].min()} to {df['Date'].max()}")
    print(f"   Unique tickers: {df['Ticker'].nunique()}")
    
    # Strategy: Keep recent data (last 3 years) which is enough for:
    # - Model inference (needs 30-60 day windows)
    # - Backtesting validation
    # - Walk-forward analysis
    cutoff_date = '2023-01-01'
    
    print(f"\n✂️  Filtering data from {cutoff_date} onwards...")
    df_subset = df[df['Date'] >= cutoff_date].copy()
    
    # Verify all tickers still have enough history
    ticker_counts = df_subset.groupby('Ticker').size()
    min_sessions = ticker_counts.min()
    
    print(f"   Subset size: {len(df_subset):,} rows ({len(df_subset)/len(df)*100:.1f}% of original)")
    print(f"   Date range: {df_subset['Date'].min()} to {df_subset['Date'].max()}")
    print(f"   Tickers retained: {df_subset['Ticker'].nunique()}")
    print(f"   Min sessions per ticker: {min_sessions}")
    
    if min_sessions < 100:
        print(f"   ⚠️  Warning: Some tickers have fewer than 100 sessions")
    
    # Save with optimal compression
    print(f"\n💾 Saving deployment subset to: {output_file}")
    df_subset.to_parquet(
        output_file,
        compression='snappy',  # Fast decompression, good compression ratio
        index=False,
        engine='pyarrow'
    )
    
    output_size_mb = output_file.stat().st_size / (1024 * 1024)
    reduction_pct = (1 - output_size_mb/file_size_mb) * 100
    
    print(f"   ✅ Saved: {output_size_mb:.1f} MB ({reduction_pct:.0f}% reduction)")
    print(f"\n{'='*80}")
    print("DEPLOYMENT SUBSET CREATED SUCCESSFULLY")
    print("="*80)
    print(f"\n📋 Next steps:")
    print(f"   1. Verify file size is acceptable: {output_size_mb:.1f} MB")
    print(f"   2. Test locally with this file")
    print(f"   3. Update .gitignore to allow this file:")
    print(f"      !data/processed/SP500_Targeted_Data_deploy.parquet")
    print(f"   4. Commit and push to trigger Render deployment")
    print(f"   5. Update service to use 'SP500_Targeted_Data_deploy.parquet'")
    
    # Also show git commands
    print(f"\n🔧 Git commands:")
    print(f"   # Remove exclusion from .gitignore")
    print(f"   # Then:")
    print(f"   git add data/processed/SP500_Targeted_Data_deploy.parquet")
    print(f"   git commit -m 'Add deployment data subset ({output_size_mb:.0f}MB)'")
    print(f"   git push origin main")
    
    return True


if __name__ == "__main__":
    try:
        success = create_deployment_subset()
        sys.exit(0 if success else 1)
    except Exception as e:
        print(f"\n❌ Error: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)
