<#
BioAssayAnalyzer - Setup Script for Windows PowerShell

This script:
- Creates a virtual environment using the py launcher (avoids Microsoft Store stub)
- Activates it
- Installs all requirements

Run this from the project folder:
    .\setup.ps1
#>

Write-Host "=== BioAssay Analyzer Setup ===" -ForegroundColor Cyan

# Make sure we're in the right directory
$projectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $projectRoot

# Use the official Python launcher "py" instead of "python"
$python = "py"

Write-Host "`nUsing Python launcher: $python" -ForegroundColor Yellow
& $python --version

# Create venv if it doesn't exist
if (-not (Test-Path ".venv")) {
    Write-Host "`nCreating virtual environment (.venv) using 'py -3 -m venv'..." -ForegroundColor Green
    & $python -3 -m venv .venv
    if ($LASTEXITCODE -ne 0) {
        Write-Host "ERROR: Failed to create venv." -ForegroundColor Red
        Write-Host "Trying explicit: py -3.13 -m venv .venv (if you have multiple versions)..." -ForegroundColor Yellow
        & $python -3.13 -m venv .venv 2>$null
        if ($LASTEXITCODE -ne 0) {
            Write-Host "Still failed. Please install Python from python.org or use the FreeCAD python manually." -ForegroundColor Red
            exit 1
        }
    }
} else {
    Write-Host "`nVirtual environment already exists." -ForegroundColor Yellow
}

# Activate
Write-Host "`nActivating virtual environment..." -ForegroundColor Green
& ".\.venv\Scripts\Activate.ps1"

# Upgrade pip and install requirements
Write-Host "`nUpgrading pip..." -ForegroundColor Green
python -m pip install --upgrade pip

Write-Host "`nInstalling requirements from requirements.txt..." -ForegroundColor Green
python -m pip install -r requirements.txt

Write-Host "`n=== Setup complete! ===" -ForegroundColor Cyan
Write-Host "To run the app next time, use: .\run.ps1" -ForegroundColor Green
Write-Host "Or manually: .\.venv\Scripts\Activate.ps1 ; streamlit run bioassay_analyzer.py" -ForegroundColor Gray
