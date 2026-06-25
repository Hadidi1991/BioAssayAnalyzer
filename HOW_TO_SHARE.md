# How to Share the BioAssay Analyzer with Others

There are several good ways to share this app, depending on how technical your friend is.

## Recommended: Deploy as a Web App (Easiest for Your Friend)

Your friend doesn't need Python or any installation. They just open a browser link.

### Steps to deploy (you do this once):

1. **Move the project out of OneDrive** (recommended)
   - OneDrive can cause problems with Python.
   - Copy the whole folder to `C:\Users\YourName\Documents\BioAssayAnalyzer` or similar.

2. **Create a GitHub repository**
   - Go to https://github.com/new
   - Name it `bioassay-analyzer`
   - Make it **Public** (required for free Streamlit hosting)
   - Do **not** initialize with README (you'll push existing files)

3. **Upload your code**
   - Option A (easiest): Drag and drop the files in the GitHub web interface.
   - Option B: Use Git (if you know it).

4. **Deploy on Streamlit Community Cloud**
   - Go to https://share.streamlit.io
   - Sign in with your GitHub account
   - Click **New app**
   - Select your repository
   - Main file: `bioassay_analyzer.py`
   - Click **Deploy**

5. Send the link to your friend (e.g. `https://yourname-bioassay-analyzer.streamlit.app`)

Your friend can use it instantly in any browser.

**Note**: The app runs on Streamlit's servers. Data is processed in the cloud (not saved).

---

## Option 2: Share via GitHub (Good for Technical Friends)

Same as above, but your friend runs it locally:

1. Friend goes to your GitHub repo
2. Clicks the green **Code** → **Download ZIP**
3. Extracts the zip
4. Runs `run.bat` (double click) or follows `QUICKSTART.txt`

They need Python 3.10+ installed.

---

## Option 3: Send a Zip File Directly

1. Clean your folder first:
   - Delete the `.venv` folder (very large)
   - Delete `__pycache__` folder
2. Zip the entire folder
3. Send the zip + tell them to read `QUICKSTART.txt`

---

## Option 4: Create a Standalone .exe (No Python Needed)

This is the most "app-like" but hardest to create.

You can use **PyInstaller** to bundle everything into one folder or one .exe.

**Pros**: Friend just runs an .exe, no Python required.

**Cons**: 
- The app becomes 300-500 MB
- Takes time to build
- Occasional antivirus false positives on Windows

Would you like me to help you create a PyInstaller version?

---

## Tips Before Sharing

- Remove any personal data or test files.
- Update the README with your name/contact if you want.
- If your friend is not on Windows, the `.bat` and `.ps1` files won't work — they'll need to use the manual commands in `QUICKSTART.txt`.
- Consider adding a small example data file (as a separate file) so they can test it.

Let me know which method you want to use and I can give you detailed copy-paste steps!
