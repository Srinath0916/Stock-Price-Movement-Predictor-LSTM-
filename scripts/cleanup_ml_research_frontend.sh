#!/bin/bash
# Script to remove ML research content from StockSense frontend
# Makes the platform user-focused rather than research-focused

set -e

cd "$(dirname "$0")/.."

echo "=================================================="
echo "StockSense Frontend ML Research Content Cleanup"
echo "=================================================="
echo ""

# Backup original file
echo "Creating backup of LandingPage.jsx..."
cp frontend/src/components/LandingPage.jsx frontend/src/components/LandingPage.jsx.backup

echo "Cleaning up landing page..."

# Create cleaned version using Python for precise editing
python3 << 'PYEOF'
import re

# Read the original file
with open('frontend/src/components/LandingPage.jsx', 'r') as f:
    lines = f.readlines()

cleaned_lines = []
skip_until = None
pillar_5_started = False
product_preview_started = False
skip_market_strip_ml = False

i = 0
while i < len(lines):
    line = lines[i]
    
    # Remove ML Benchmark from hero market strip (lines ~450-457)
    if '<div className="market-strip-item">' in line and i > 440:
        # Check if next few lines contain "ML Benchmark"
        lookahead = ''.join(lines[i:i+5])
        if 'ML Benchmark' in lookahead or '51.75' in lookahead:
            # Skip this market strip item and its divider
            while i < len(lines) and '</div>' not in lines[i]:
                i += 1
            i += 1  # Skip the closing </div>
            # Also skip the preceding divider
            if i < len(lines) and 'strip-divider' in lines[i]:
                i += 1
            continue
    
    # Remove accuracy reference in pred-mini-footer (line ~600)
    if 'pred-mini-footer' in line:
        # Include the opening div
        cleaned_lines.append(line)
        i += 1
        # Skip the Info icon line
        if i < len(lines) and '<Info' in lines[i]:
            i += 1
        # Replace the content span with simplified version
        if i < len(lines) and '<span>' in lines[i]:
            cleaned_lines.append('                      <span>Experimental research model for directional analysis. Not financial advice.</span>\n')
            i += 1
        continue
    
    # Remove Pillar 5 (Model Evaluation) - lines ~741-757
    if '/* Pillar 5:' in line or 'Pillar 5:' in line:
        pillar_5_started = True
        # Skip until end of this pillar card
        while i < len(lines):
            if '</div>' in lines[i] and 'pillar-card' in ''.join(lines[max(0,i-10):i]):
                i += 1
                # Skip extra newlines
                while i < len(lines) and lines[i].strip() == '':
                    i += 1
                break
            i += 1
        continue
    
    # Remove entire Product Preview section (lines ~761-940)
    if 'product-preview-section' in line:
        product_preview_started = True
        # Skip until closing </section>
        depth = 1
        i += 1
        while i < len(lines) and depth > 0:
            if '<section' in lines[i]:
                depth += 1
            elif '</section>' in lines[i]:
                depth -= 1
            i += 1
        continue
    
    # Remove Model Evaluation from footer (lines ~1049-1051)
    if 'Model Evaluation' in line and 'col-header' in line:
        # Skip this header
        i += 1
        # Skip the Model Performance button
        if i < len(lines) and 'Model Performance' in lines[i]:
            i += 1
        continue
    
    # Remove accuracy spec from footer (lines ~1075-1077)
    if '51.75% (+0.11 pp Edge)' in line:
        # Skip the entire spec item
        start_i = i
        while i > 0 and '<div className="spec-item' not in lines[i]:
            i -= 1
        # Now skip forward past the entire spec-item
        i = start_i
        while i < len(lines) and '</div>' not in lines[i]:
            i += 1
        i += 1  # Skip closing </div>
        continue
    
    cleaned_lines.append(line)
    i += 1

# Write cleaned content
with open('frontend/src/components/LandingPage.jsx', 'w') as f:
    f.writelines(cleaned_lines)

print("✓ LandingPage.jsx cleaned")
PYEOF

echo "✓ Landing page cleanup complete"
echo ""

echo "Searching for remaining ML research references..."
grep -n "51.75\|accuracy.*%\|precision.*%\|recall.*%\|F1.*score\|confusion matrix" frontend/src/components/LandingPage.jsx || echo "✓ No remaining accuracy percentages in LandingPage"
echo ""

echo "Backup saved to: frontend/src/components/LandingPage.jsx.backup"
echo "To restore: mv frontend/src/components/LandingPage.jsx.backup frontend/src/components/LandingPage.jsx"
echo ""
echo "=================================================="
echo "Cleanup Complete!"
echo "=================================================="
