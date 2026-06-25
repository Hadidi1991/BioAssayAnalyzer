<#
BioAssayAnalyzer - Run Script (PowerShell)

Launches the Streamlit app after activating the venv.

Usage:
    .\run.ps1
#>

$projectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $projectRoot

$venvActivate = ".\.venv\Scripts\Activate.ps1"

if (-not (Test-Path $venvActivate)) {
    Write-Host "Virtual environment not found!" -ForegroundColor Red
    Write-Host "Please run .\setup.ps1 first." -ForegroundColor Yellow
    exit 1
}

Write-Host "Activating virtual environment..." -ForegroundColor Cyan
. $venvActivate

if (-not (Get-Command streamlit -ErrorAction SilentlyContinue)) {
    Write-Host "streamlit not found in venv. Installing now..." -ForegroundColor Yellow
    pip install -r requirements.txt
}

Write-Host "Starting BioAssay Analyzer..." -ForegroundColor Green
streamlit run bioassay_analyzer.py
