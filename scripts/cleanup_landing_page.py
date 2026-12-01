#!/usr/bin/env python3
"""
Clean up ML research content from StockSense landing page.
Transforms the page from a research dashboard to a user-focused stock analysis platform.
"""

import re
import sys
from pathlib import Path

# File paths
PROJECT_ROOT = Path(__file__).parent.parent
LANDING_PAGE = PROJECT_ROOT / "frontend/src/components/LandingPage.jsx"
BACKUP_FILE = PROJECT_ROOT / "frontend/src/components/LandingPage.jsx.backup"

def main():
    print("="*80)
    print("StockSense Frontend - ML Research Content Cleanup")
    print("="*80)
    print()
    
    if not LANDING_PAGE.exists():
        print(f"❌ Error: {LANDING_PAGE} not found")
        return 1
    
    # Backup original
    print(f"📦 Creating backup: {BACKUP_FILE.name}")
    content = LANDING_PAGE.read_text()
    BACKUP_FILE.write_text(content)
    
    lines = content.split('\n')
    cleaned = []
    i = 0
    
    changes_made = []
    
    while i < len(lines):
        line = lines[i]
        
        # 1. Remove ML Benchmark strip item from hero (~line 450-457)
        if i < len(lines) - 10 and 'market-strip-item' in line:
            lookahead = '\n'.join(lines[i:i+8])
            if 'ML Benchmark' in lookahead and '51.75' in lookahead:
                # Also remove preceding divider
                if cleaned and 'strip-divider' in cleaned[-1]:
                    cleaned.pop()
                # Skip this entire strip-item block
                while i < len(lines) and not (lines[i].strip().startswith('</div>') and 'market-strip-item' in '\n'.join(lines[max(0,i-6):i])):
                    i += 1
                i += 1  # skip closing </div>
                changes_made.append(f"Line {i}: Removed ML Benchmark market strip")
                continue
        
        # 2. Simplify prediction card footer text (~line 596-600)
        if 'pred-mini-footer' in line:
            cleaned.append(line)
            i += 1
            # Keep Info icon
            if i < len(lines) and '<Info' in lines[i]:
                cleaned.append(lines[i])
                i += 1
            # Replace verbose text with simplified version
            if i < len(lines) and 'Experimental research model' in lines[i]:
                indent = len(lines[i]) - len(lines[i].lstrip())
                cleaned.append(' ' * indent + '<span>Experimental directional analysis. Not financial advice.</span>\n')
                changes_made.append(f"Line {i}: Simplified prediction disclaimer")
                i += 1
                continue
        
        # 3. Remove Pillar 5: Model Evaluation (~line 741-758)
        if '{/* Pillar 5:' in line or '/* Pillar 5:' in line:
            start_line = i
            # Skip entire pillar card div block
            depth = 0
            started = False
            while i < len(lines):
                if 'pillar-card' in lines[i] and '<div' in lines[i]:
                    started = True
                    depth += 1
                elif started and '<div' in lines[i]:
                    depth += 1
                elif started and '</div>' in lines[i]:
                    depth -= 1
                    if depth == 0:
                        i += 1
                        break
                i += 1
            changes_made.append(f"Line {start_line}-{i}: Removed Pillar 5 (Model Evaluation)")
            continue
        
        # 4. Remove entire Product Preview section (~line 761-940)
        if 'product-preview-section' in line and '<section' in line:
            start_line = i
            depth = 1
            i += 1
            while i < len(lines) and depth > 0:
                if '<section' in lines[i]:
                    depth += 1
                elif '</section>' in lines[i]:
                    depth -= 1
                    if depth == 0:
                        i += 1
                        break
                i += 1
            changes_made.append(f"Line {start_line}-{i}: Removed Product Preview section")
            continue
        
        # 5. Remove Model Evaluation from footer navigation (~line 1049-1051)
        if i < len(lines) - 2 and 'col-header' in line and 'Model Evaluation' in line:
            # Skip header and next button
            i += 1
            if 'Model Performance' in lines[i]:
                i += 1
            changes_made.append(f"Line {i}: Removed Model Evaluation footer link")
            continue
        
        # 6. Remove accuracy spec from technical details footer (~line 1073-1077)
        if '51.75% (+0.11 pp Edge)' in line:
            # Find start of spec-item
            backtrack = i
            while backtrack > 0 and '<div className="spec-item' not in lines[backtrack]:
                backtrack -= 1
            # Skip from spec-item start to beyond closing div
            while i < len(lines):
                if '</div>' in lines[i] and i > backtrack + 2:
                    i += 1
                    break
                i += 1
            changes_made.append(f"Line {backtrack}-{i}: Removed accuracy spec item")
            continue
        
        cleaned.append(line)
        i += 1
    
    # Write cleaned content
    cleaned_content = '\n'.join(cleaned)
    LANDING_PAGE.write_text(cleaned_content)
    
    print(f"✅ Cleaned {len(changes_made)} sections from landing page:")
    for change in changes_made:
        print(f"   • {change}")
    
    # Verify no ML research metrics remain
    print()
    print("🔍 Verifying cleanup...")
    remaining_issues = []
    for i, line in enumerate(cleaned, 1):
        if any(term in line for term in ['51.75', '51.64', '458,428', 'baseline accuracy', 'F1 score']):
            remaining_issues.append(f"Line {i}: {line.strip()[:80]}")
    
    if remaining_issues:
        print(f"⚠️  Found {len(remaining_issues)} potential remaining ML metrics:")
        for issue in remaining_issues[:5]:
            print(f"   {issue}")
    else:
        print("✅ No remaining ML research metrics found in landing page")
    
    print()
    print(f"📄 Original backed up to: {BACKUP_FILE.name}")
    print(f"📝 Cleaned file saved to: {LANDING_PAGE.name}")
    print()
    print("="*80)
    print("Landing Page Cleanup Complete!")
    print("="*80)
    
    return 0

if __name__ == '__main__':
    sys.exit(main())
