@echo off
cd /d "%~dp0"

echo Activating virtual environment...
call .venv\Scripts\activate.bat

echo Starting BioAssay Analyzer...
streamlit run bioassay_analyzer.py

pause
