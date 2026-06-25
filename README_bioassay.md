# BioAssay Plate Analyzer - Python Standalone Version

A faithful port of the original `bioassay_analyzer.tsx` (React) as a Python application.

## Features
- Paste or upload 96-well plate data (tab / comma / whitespace)
- Background correction using mean of blanks
- Weighted Least Squares (WLS) standard curve (identical math)
- Concentration calculations + statistics
- Welch's t-test p-values vs untreated control + significance stars
- Standard curve plot with error bars
- Export CSV (always available)
- Export DOCX (when `python-docx` is installed)

## Two ways to run

### 1. Streamlit web UI (best experience)

**Important for Windows users:**  
The `python` command on many Windows machines points to a Microsoft Store stub and fails.  
Use the official **py launcher** instead.

```powershell
cd "path\to\BioAssayAnalyzer"

# Create venv using the py launcher (recommended)
py -3 -m venv .venv

# Activate
.\.venv\Scripts\Activate.ps1

# Install dependencies
pip install -r requirements.txt

# Run the app
streamlit run bioassay_analyzer.py
```

The app will open in your browser at http://localhost:8501.

**Even easier (Windows):** Just run the helper scripts:
- Double-click `run.bat`, or
- In PowerShell: `.\setup.ps1` (first time) then `.\run.ps1`

See `QUICKSTART.txt` or `HOW_TO_SHARE.md` for more options.

### 2. Pure CLI (no extra UI dependencies)

```powershell
# After installing only the core packages (or using any env with numpy + pandas + matplotlib + scipy)
python bioassay_analyzer.py -i my_plate.txt --csv report.csv --print
```

You can even run it without Streamlit installed — it automatically falls back to CLI.

## CLI examples

```powershell
python bioassay_analyzer.py -i plate_data.txt --print
python bioassay_analyzer.py -i plate_data.txt --csv BioAssay_Report.csv
python bioassay_analyzer.py -i plate_data.txt --docx BioAssay_Report.docx
cat plate_data.txt | python bioassay_analyzer.py -i - --csv out.csv
```

## Data Layout (same as original)
- Minimum 8 rows (A–H)
- Uses first 12 columns
- Standards, blanks, untreated (Just Hela), unstimulated and stimulated groups follow the exact column/row mapping from the .tsx file.

The default/example data is the same as the React version.

## As a library

```python
from bioassay_analyzer import parse_plate_data, process_data, generate_csv

rows = parse_plate_data(open("data.txt").read())
result = process_data(rows)
print(result.wls)
open("report.csv", "w").write(generate_csv(result))
```

## Notes
- Welch t-test uses `scipy.stats.ttest_ind(..., equal_var=False)` when SciPy is present (recommended).
- WLS implementation and all table groupings match the original React code.
- The script is self-contained for core functionality. Only `streamlit` + `python-docx` are optional extras.

## Files in the folder
- `bioassay_analyzer.py` — full app + CLI
- `requirements.txt`
- `README_bioassay.md`

Enjoy! Let me know if you want a pure Tkinter desktop version or any tweaks.