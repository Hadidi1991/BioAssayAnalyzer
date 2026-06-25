#!/usr/bin/env python3
"""
BioAssay Plate Analyzer - Standalone Python Version

Replicates the original React bioassay_analyzer.tsx functionality.

Run as Streamlit app (recommended):
    pip install -r requirements.txt
    streamlit run bioassay_analyzer.py

Run as CLI (no browser):
    python bioassay_analyzer.py --help
    python bioassay_analyzer.py -i data.txt --csv out.csv --docx out.docx

You can also import the functions from other Python scripts.
"""

import argparse
import io
import re
import sys
from dataclasses import dataclass
from typing import List, Dict, Optional

# Defer heavy scientific imports so CLI --help works before packages are installed
# They will be imported inside the functions that need them.
_np = None
_pd = None
_plt = None

def _ensure_deps():
    """Lazily import numpy, pandas, matplotlib when actually needed."""
    global _np, _pd, _plt
    if _np is None:
        try:
            import numpy as np
            import pandas as pd
            import matplotlib.pyplot as plt
            _np = np
            _pd = pd
            _plt = plt
        except ImportError as e:
            print("ERROR: Missing required packages.")
            print("Please run:  pip install numpy pandas matplotlib scipy")
            print("Or use the setup script:  .\\setup.ps1")
            print(f"Original error: {e}")
            sys.exit(3)
    return _np, _pd, _plt

# Streamlit is optional
try:
    import streamlit as st
    HAS_STREAMLIT = True
except ImportError:
    HAS_STREAMLIT = False
    st = None  # type: ignore

# Optional DOCX support
try:
    from docx import Document
    from docx.enum.text import WD_ALIGN_PARAGRAPH
    HAS_DOCX = True
except ImportError:
    HAS_DOCX = False


# =============================================================================
# Core reusable analysis functions (importable from other code)
# =============================================================================

STANDARD_CONCS = [1.5625, 3.125, 6.25, 12.5, 25, 50, 100]  # S7 to S1


def parse_plate_data(text: str) -> List[List[float]]:
    """Parse pasted TSV / CSV / whitespace separated plate data."""
    text = text.strip()
    if not text:
        return []
    rows = []
    for line in text.splitlines():
        line = line.strip()
        if not line:
            continue
        # Split on tab, comma or whitespace
        parts = re.split(r'[\t,]+|\s+', line)
        row_vals = []
        for p in parts:
            p = p.strip()
            if not p:
                continue
            try:
                row_vals.append(float(p))
            except ValueError:
                row_vals.append(0.0)
        if row_vals:
            rows.append(row_vals)
    return rows


def welch_ttest_pvalue(arr1, arr2) -> Optional[float]:
    """Welch's unequal variance t-test."""
    np, _, _ = _ensure_deps()
    a1 = np.asarray(arr1, dtype=float)
    a2 = np.asarray(arr2, dtype=float)
    if len(a1) < 2 or len(a2) < 2:
        return None
    try:
        from scipy.stats import ttest_ind
        return float(ttest_ind(a1, a2, equal_var=False).pvalue)
    except Exception:
        # Fallback
        mean1, mean2 = a1.mean(), a2.mean()
        var1 = a1.var(ddof=1)
        var2 = a2.var(ddof=1)
        n1, n2 = len(a1), len(a2)
        if var1 == 0 and var2 == 0:
            return 1.0 if np.isclose(mean1, mean2) else 0.0
        from math import erf, sqrt
        t = abs(mean1 - mean2) / np.sqrt(var1 / n1 + var2 / n2)
        z = t
        p = 0.5 * (1.0 - erf(z / sqrt(2)))
        return float(min(1.0, 2 * p))


def significance_stars(p: Optional[float]) -> str:
    if p is None:
        return ""
    try:
        import math
        if math.isnan(p):
            return ""
    except Exception:
        pass
    if p < 0.0001:
        return "****"
    if p < 0.001:
        return "***"
    if p < 0.01:
        return "**"
    if p < 0.05:
        return "*"
    return "ns"


@dataclass
class AnalysisResult:
    table1: "pd.DataFrame"
    table2: "pd.DataFrame"
    table3: Dict
    unstim_tables: List[Dict]
    stim_tables: List[Dict]
    mean_blank: float
    wls: Dict[str, float]
    conc: List[float]
    std_data_avgs: List[float]
    std_data_stds: List[float]


def process_data(rows: List[List[float]]) -> Optional[AnalysisResult]:
    """Full analysis - mirrors the original TSX logic."""
    np, pd, _ = _ensure_deps()

    if len(rows) < 8:
        return None

    max_cols = max((len(r) for r in rows), default=0)
    if max_cols < 12:
        for r in rows:
            r.extend([0.0] * (12 - len(r)))

    def extract(col: int, start_row: int, end_row: int):
        out = []
        for i in range(start_row, end_row + 1):
            val = rows[i][col] if i < len(rows) and col < len(rows[i]) else 0.0
            out.append(val)
        return np.array(out, dtype=float)

    blanks = extract(0, 0, 3)
    s1 = extract(0, 4, 7)
    s2 = extract(1, 0, 3)
    s3 = extract(1, 4, 7)
    s4 = extract(2, 0, 3)
    s5 = extract(2, 4, 7)
    s6 = extract(3, 0, 3)
    s7 = extract(3, 4, 7)

    mean_blank = float(blanks.mean())

    # Table 1
    t1_rows = []
    for i in range(4):
        t1_rows.append({
            "standards": f"Replicate {i+1}",
            "S1": s1[i], "S2": s2[i], "S3": s3[i], "S4": s4[i],
            "S5": s5[i], "S6": s6[i], "S7": s7[i], "blank": blanks[i]
        })
    for _ in range(4):
        t1_rows.append({"standards": "Blank", "S1": "", "S2": "", "S3": "", "S4": "",
                        "S5": "", "S6": "", "S7": "", "blank": ""})
    table1 = pd.DataFrame(t1_rows)

    def get_corrected(raw):
        corr = raw - mean_blank
        return {
            "rep4": float(corr[3]), "rep3": float(corr[2]),
            "rep2": float(corr[1]), "rep1": float(corr[0]),
            "avg": float(corr.mean()),
            "stdDev": float(corr.std(ddof=1)) if len(corr) > 1 else 0.0,
        }

    t2_blank = {"label": "blank", **get_corrected(blanks)}
    t2 = [
        t2_blank,
        {"label": "S7", **get_corrected(s7)},
        {"label": "S6", **get_corrected(s6)},
        {"label": "S5", **get_corrected(s5)},
        {"label": "S4", **get_corrected(s4)},
        {"label": "S3", **get_corrected(s3)},
        {"label": "S2", **get_corrected(s2)},
        {"label": "S1", **get_corrected(s1)},
    ]
    table2 = pd.DataFrame(t2)

    # WLS (exact algorithm from the TS)
    std_list = t2[1:]  # S7 ... S1
    W = Wx = Wy = Wxx = Wxy = 0.0
    for i, row in enumerate(std_list):
        x = STANDARD_CONCS[i]
        y = row["avg"]
        var = row["stdDev"] ** 2
        w = 1.0 / var if var > 0 else 1e6
        W += w; Wx += w * x; Wy += w * y; Wxx += w * x * x; Wxy += w * x * y

    denom = W * Wxx - Wx * Wx
    m = (W * Wxy - Wx * Wy) / denom if abs(denom) > 1e-12 else 0.0
    b = (Wy - m * Wx) / W if W else 0.0

    # Weighted R2
    ybar = Wy / W if W else 0.0
    SS_tot = SS_res = 0.0
    for i, row in enumerate(std_list):
        x = STANDARD_CONCS[i]
        y = row["avg"]
        var = row["stdDev"] ** 2
        w = 1.0 / var if var > 0 else 1e6
        SS_tot += w * (y - ybar) ** 2
        SS_res += w * (y - (m * x + b)) ** 2
    r2 = 1.0 - (SS_res / SS_tot) if SS_tot > 0 else 0.0

    wls = {"m": float(m), "b": float(b), "r2": float(r2)}

    # Table 3 - Just Hela (column index 7, rows 4-7)
    hela_raw = extract(7, 4, 7)
    hela_conc = (hela_raw - mean_blank - b) / m
    hela_avg = float(hela_conc.mean())
    hela_std = float(hela_conc.std(ddof=1)) if len(hela_conc) > 1 else 0.0
    table3 = {
        "rawValues": hela_raw.tolist(),
        "concs": hela_conc.tolist(),
        "avg": hela_avg,
        "std": hela_std,
    }

    control_concs = np.array(table3["concs"])

    # Unstimulated groups (Table 4)
    unstim_cfg = [
        ("Unstim control", extract(4, 0, 3)),
        ("Unstim AuBC7 (5)", extract(4, 4, 7)),
        ("Unstim AuBC7 (10)", extract(5, 0, 3)),
        ("Unstim AuFABC7 (5)", extract(5, 4, 7)),
        ("Unstim AuFABC7 (10)", extract(6, 0, 3)),
        ("Unstim AuMTX (5)", extract(6, 4, 7)),
        ("Unstim AuMTX (10)", extract(7, 0, 3)),
    ]
    unstim_tables = []
    for label, raw in unstim_cfg:
        concs = (raw - mean_blank - b) / m
        avg = float(concs.mean())
        stdv = float(concs.std(ddof=1)) if len(concs) > 1 else 0.0
        p = welch_ttest_pvalue(concs, control_concs)
        unstim_tables.append({
            "label": label, "rawValues": raw.tolist(), "concs": concs.tolist(),
            "avg": avg, "std": stdv, "pValue": p
        })

    # Stimulated groups (Table 5)
    stim_cfg = [
        ("LPS control", extract(8, 0, 3)),
        ("stim AuBC7 (5)", extract(8, 4, 7)),
        ("stim AuBC7 (10)", extract(9, 0, 3)),
        ("stim AuFABC7 (5)", extract(9, 4, 7)),
        ("stim AuFABC7 (10)", extract(10, 0, 3)),
        ("stim AuMTX (5)", extract(10, 4, 7)),
        ("stim AuMTX (10)", extract(11, 0, 3)),
    ]
    stim_tables = []
    for label, raw in stim_cfg:
        concs = (raw - mean_blank - b) / m
        avg = float(concs.mean())
        stdv = float(concs.std(ddof=1)) if len(concs) > 1 else 0.0
        p = welch_ttest_pvalue(concs, control_concs)
        stim_tables.append({
            "label": label, "rawValues": raw.tolist(), "concs": concs.tolist(),
            "avg": avg, "std": stdv, "pValue": p
        })

    std_avgs = [row["avg"] for row in std_list]
    std_stds = [row["stdDev"] for row in std_list]

    return AnalysisResult(
        table1=table1, table2=table2, table3=table3,
        unstim_tables=unstim_tables, stim_tables=stim_tables,
        mean_blank=mean_blank, wls=wls,
        conc=STANDARD_CONCS[:],
        std_data_avgs=std_avgs, std_data_stds=std_stds,
    )


# =============================================================================
# Export helpers (used by both CLI and UI)
# =============================================================================

def generate_csv(result: AnalysisResult) -> str:
    _ensure_deps()  # Make sure numpy is available for significance_stars etc.
    out = ["BioAssay Plate Analyzer Report", ""]
    out.append("Table 1: Raw Standards Layout")
    out.append("standards,S1,S2,S3,S4,S5,S6,S7,blank")
    for _, r in result.table1.iterrows():
        vals = [str(r.standards)]
        for c in ["S1", "S2", "S3", "S4", "S5", "S6", "S7", "blank"]:
            v = r[c]
            vals.append(f"{float(v):.3f}" if isinstance(v, (int, float)) and v != "" else "")
        out.append(",".join(vals))
    out.append("")

    out.append(f"Table 2: Corrected Data & Statistics (Mean Blank = {result.mean_blank:.4f})")
    out.append("Label,Rep 4 (Corr),Rep 3 (Corr),Rep 2 (Corr),Rep 1 (Corr),Average,Std. Dev")
    for _, r in result.table2.iterrows():
        out.append(f"{r.label},{r.rep4:.4f},{r.rep3:.4f},{r.rep2:.4f},{r.rep1:.4f},{r.avg:.4f},{r.stdDev:.4f}")
    out.append("")

    m, b, r2 = result.wls["m"], result.wls["b"], result.wls["r2"]
    sign = "+" if b >= 0 else "-"
    out.append("Weighted Least Squares (WLS) Regression")
    out.append(f"Equation,y = {m:.8f}x {sign} {abs(b):.8f}")
    out.append(f"R2,{r2:.5f}")
    out.append("Weighting Method,1 / Variance (1/σ²)")
    out.append("")

    out.append("Table 3: Untreated Control (Just Hela)")
    out.append("Main control")
    out.append("Just Hela,calculated conc,ave,STD")
    for i, (rv, cv) in enumerate(zip(result.table3["rawValues"], result.table3["concs"])):
        if i == 0:
            out.append(f"{rv:.3f},{cv:.4f},{result.table3['avg']:.4f},{result.table3['std']:.4f}")
        else:
            out.append(f"{rv:.3f},{cv:.4f},,")
    out.append("")

    def add_groups(title, groups):
        out.append(title)
        for g in groups:
            out.append(f"{g['label']},calculated conc,ave,STD,T-test")
            pstr = f"{g['pValue']:.4f} {significance_stars(g['pValue'])}" if g["pValue"] is not None else "N/A"
            for i, (rv, cv) in enumerate(zip(g["rawValues"], g["concs"])):
                if i == 0:
                    out.append(f"{rv:.3f},{cv:.4f},{g['avg']:.4f},{g['std']:.4f},{pstr}")
                else:
                    out.append(f"{rv:.3f},{cv:.4f},,,")
            out.append("")

    add_groups("Table 4: Unstimulated Controls vs Untreated Control", result.unstim_tables)
    add_groups("Table 5: Stimulated Controls vs Untreated Control", result.stim_tables)
    return "\n".join(out)


def generate_docx(result: AnalysisResult) -> Optional[bytes]:
    if not HAS_DOCX:
        return None
    doc = Document()
    h = doc.add_heading("BioAssay Plate Analyzer Report", 0)
    h.alignment = WD_ALIGN_PARAGRAPH.CENTER

    doc.add_heading("Table 1: Raw Standards Layout", level=1)
    t = doc.add_table(rows=1, cols=9)
    t.style = "Table Grid"
    headers = ["standards", "S1", "S2", "S3", "S4", "S5", "S6", "S7", "blank"]
    for i, htext in enumerate(headers):
        t.rows[0].cells[i].text = htext
    for _, r in result.table1.iterrows():
        row = t.add_row().cells
        row[0].text = str(r["standards"])
        for j, c in enumerate(["S1", "S2", "S3", "S4", "S5", "S6", "S7", "blank"]):
            v = r[c]
            row[j+1].text = f"{v:.3f}" if isinstance(v, (int, float)) else ""

    doc.add_heading("Table 2: Corrected Data & Statistics", level=1)
    doc.add_paragraph(f"Mean Blank = {result.mean_blank:.4f}")
    t = doc.add_table(rows=1, cols=7)
    t.style = "Table Grid"
    for i, htext in enumerate(["Label", "Rep4", "Rep3", "Rep2", "Rep1", "Avg", "Std"]):
        t.rows[0].cells[i].text = htext
    for _, r in result.table2.iterrows():
        row = t.add_row().cells
        row[0].text = str(r["label"])
        for j, k in enumerate(["rep4", "rep3", "rep2", "rep1", "avg", "stdDev"]):
            row[j+1].text = f"{r[k]:.4f}"

    doc.add_heading("WLS Regression", level=1)
    m, b, r2 = result.wls["m"], result.wls["b"], result.wls["r2"]
    sign = "+" if b >= 0 else "-"
    p = doc.add_paragraph()
    p.add_run(f"y = {m:.8f}x {sign} {abs(b):.8f}    R² = {r2:.5f}")

    doc.add_heading("Table 3: Untreated Control (Just Hela)", level=1)
    # simplified

    def dump_groups(title, groups):
        doc.add_heading(title, level=1)
        for g in groups:
            p = doc.add_paragraph()
            p.add_run(g["label"]).bold = True
            p.add_run(f"   avg={g['avg']:.4f}  std={g['std']:.4f}  p={g['pValue']}")

    dump_groups("Table 4 - Unstimulated", result.unstim_tables)
    dump_groups("Table 5 - Stimulated", result.stim_tables)

    buf = io.BytesIO()
    doc.save(buf)
    buf.seek(0)
    return buf.getvalue()


# =============================================================================
# STREAMLIT UI
# =============================================================================

def run_streamlit_ui():
    """The complete interactive UI."""
    st.set_page_config(page_title="BioAssay Plate Analyzer", page_icon="🧪", layout="wide")

    st.title("🧪 BioAssay Plate Analyzer")
    st.markdown(
        "**Instructions:**\n"
        "1. Copy your 96-well data from Excel (select the cells and copy)\n"
        "2. Paste it into the box below (tab or comma separated values work)\n"
        "3. Click the **Analyze Data** button to run the calculations"
    )

    # === INPUT SECTION ===
    st.subheader("1. Paste Your Data")

    raw_text = st.text_area(
        "Paste data from Excel here",
        value=st.session_state.get("raw_input", ""),
        height=220,
        placeholder=(
            "Paste your plate data here...\n\n"
            "• First row = Row A of the plate\n"
            "• Columns separated by tabs or commas\n"
            "• Need at least 8 rows (A–H) and the first 12 columns"
        ),
        key="data_paste_box",
        help="Copy from Excel and paste directly. Tabs and commas are both supported."
    )

    # Optional file upload
    with st.expander("Or upload a file instead (optional)"):
        uploaded = st.file_uploader(
            "Upload .txt, .csv or .tsv file",
            type=["txt", "csv", "tsv", "dat"],
            key="file_uploader"
        )
        if uploaded is not None:
            try:
                file_content = uploaded.getvalue().decode("utf-8", errors="ignore")
                raw_text = file_content
                st.session_state["raw_input"] = raw_text
                st.success("File loaded successfully. You can edit the data above or click **Analyze Data**.")
                st.rerun()
            except Exception as e:
                st.error(f"Could not read file: {e}")

    # === ANALYZE BUTTON ===
    st.subheader("2. Run Analysis")
    analyze_clicked = st.button(
        "🔬 Analyze Data",
        type="primary",
        use_container_width=True,
        help="Click to process the data and calculate standard curve + statistics"
    )

    # Process only when button is clicked
    result = None
    if analyze_clicked:
        if not raw_text or not raw_text.strip():
            st.error("Please paste some data first.")
        else:
            rows = parse_plate_data(raw_text)
            result = process_data(rows) if rows else None

            if result:
                st.session_state["last_result"] = result
                st.session_state["last_raw"] = raw_text
                st.success("Analysis completed successfully!")
            else:
                st.error("Could not process the data. Make sure you have at least 8 rows of numeric values.")

    # Use previously computed result if available (so results stay visible)
    if result is None and "last_result" in st.session_state:
        result = st.session_state["last_result"]

    if result is None:
        st.info("Paste your data from Excel in the box above, then click **Analyze Data** to see the results, tables, and standard curve.")
        return

    # Save current input for convenience
    st.session_state["raw_input"] = raw_text

    # === RESULTS SECTION ===
    st.divider()
    st.subheader("Results")

    # === Exports ===
    st.markdown("**Export results**")
    c1, c2 = st.columns(2)
    with c1:
        csv_str = generate_csv(result)
        st.download_button("📥 Download CSV", csv_str.encode("utf-8"), "BioAssay_Report.csv", "text/csv", use_container_width=True)
    with c2:
        if HAS_DOCX:
            doc_bytes = generate_docx(result)
            if doc_bytes:
                st.download_button("📄 Download DOCX", doc_bytes, "BioAssay_Report.docx", use_container_width=True)
        else:
            st.caption("Install `python-docx` for .docx export")


    # === Table 1 ===
    st.subheader("Table 1: Raw Standards Layout")
    st.dataframe(result.table1, use_container_width=True, hide_index=True)

    # === Table 2 ===
    st.subheader(f"Table 2: Corrected Data & Statistics (Mean Blank = {result.mean_blank:.4f})")
    st.dataframe(
        result.table2.style.format("{:.4f}", subset=["rep4", "rep3", "rep2", "rep1", "avg", "stdDev"]),
        use_container_width=True, hide_index=True
    )

    # === WLS + Plot ===
    st.subheader("Weighted Least Squares (WLS) Regression")
    m, b, r2 = result.wls["m"], result.wls["b"], result.wls["r2"]
    sign = "+" if b >= 0 else "-"

    left, right = st.columns([1, 1.5])
    with left:
        st.metric("Slope m", f"{m:.8f}")
        st.metric("Intercept b", f"{sign} {abs(b):.8f}")
        st.metric("R²", f"{r2:.5f}")
        st.caption("Weighting = 1 / variance")

    with right:
        np, _, plt = _ensure_deps()
        fig, ax = plt.subplots(figsize=(6.5, 3.8))
        x = np.array(result.conc)
        y = np.array(result.std_data_avgs)
        e = np.array(result.std_data_stds)
        xline = np.linspace(0, 100, 300)
        ax.plot(xline, m * xline + b, "m--", lw=2, label="WLS fit")
        ax.errorbar(x, y, yerr=e, fmt="o", color="#2563eb", ecolor="#475569", capsize=3, markersize=6)
        ax.set_xlabel("Concentration (µM)")
        ax.set_ylabel("Avg Corrected OD")
        ax.grid(True, alpha=0.3)
        ax.legend()
        st.pyplot(fig, use_container_width=True)
        plt.close(fig)

    # === Table 3 ===
    st.subheader("Table 3: Untreated Control (Just Hela)")
    _, pd, _ = _ensure_deps()
    t3 = pd.DataFrame({
        "raw": [f"{v:.3f}" for v in result.table3["rawValues"]],
        "calculated conc": [f"{v:.4f}" for v in result.table3["concs"]],
    })
    t3.loc[0, "ave"] = f"{result.table3['avg']:.4f}"
    t3.loc[0, "std"] = f"{result.table3['std']:.4f}"
    st.dataframe(t3, use_container_width=True, hide_index=True)

    # Tables 4 & 5
    def show_groups(title, groups):
        _, pd, _ = _ensure_deps()  # ensure inside nested function for robustness
        st.subheader(title)
        for g in groups:
            st.markdown(f"**{g['label']}**")
            df = pd.DataFrame({
                "raw": [f"{v:.3f}" for v in g["rawValues"]],
                "conc": [f"{v:.4f}" for v in g["concs"]],
            })
            df.loc[0, "avg"] = f"{g['avg']:.4f}"
            df.loc[0, "std"] = f"{g['std']:.4f}"
            pstr = f"{g['pValue']:.4f} {significance_stars(g['pValue'])}" if g["pValue"] is not None else "N/A"
            df.loc[0, "p"] = pstr
            for ii in range(1, 4):
                df.loc[ii, "avg"] = df.loc[ii, "std"] = df.loc[ii, "p"] = ""
            st.dataframe(df, use_container_width=True, hide_index=True)

    show_groups("Table 4: Unstimulated vs Untreated Control", result.unstim_tables)
    show_groups("Table 5: Stimulated vs Untreated Control", result.stim_tables)

    st.caption("Welch t-test p-values. * p<0.05 ** p<0.01 *** p<0.001 **** p<0.0001")

    # === Reset button ===
    st.divider()
    if st.button("🗑️ Clear results & start new analysis", type="secondary"):
        for key in ["last_result", "last_raw", "raw_input"]:
            if key in st.session_state:
                del st.session_state[key]
        st.rerun()


if HAS_STREAMLIT:
    run_streamlit_ui()


# =============================================================================
# CLI (works even without streamlit)
# =============================================================================

def run_cli():
    parser = argparse.ArgumentParser(description="BioAssay Plate Analyzer (Python)")
    parser.add_argument("-i", "--input", help="Input file with plate data (or '-' for stdin)")
    parser.add_argument("--csv", help="Write CSV report to this file")
    parser.add_argument("--docx", help="Write DOCX report to this file (needs python-docx)")
    parser.add_argument("--print", action="store_true", help="Print key results to stdout")
    args = parser.parse_args()

    if args.input:
        if args.input == "-":
            text = sys.stdin.read()
        else:
            with open(args.input, encoding="utf-8") as f:
                text = f.read()
    else:
        print("No input given. Use -i file.txt or paste via stdin.")
        print("Example: python bioassay_analyzer.py -i my_plate.txt --csv report.csv")
        parser.print_help()
        sys.exit(1)

    rows = parse_plate_data(text)
    res = process_data(rows)
    if res is None:
        print("ERROR: Could not process data (need at least 8 rows).")
        sys.exit(2)

    if args.print or not (args.csv or args.docx):
        print(f"Mean blank: {res.mean_blank:.4f}")
        print(f"WLS: y = {res.wls['m']:.8f}x + {res.wls['b']:.8f}   R²={res.wls['r2']:.5f}")
        print(f"Just Hela avg conc: {res.table3['avg']:.4f} ± {res.table3['std']:.4f}")

    if args.csv:
        with open(args.csv, "w", encoding="utf-8") as f:
            f.write(generate_csv(res))
        print(f"Wrote {args.csv}")

    if args.docx:
        if not HAS_DOCX:
            print("python-docx not installed. pip install python-docx")
            sys.exit(3)
        data = generate_docx(res)
        with open(args.docx, "wb") as f:
            f.write(data)
        print(f"Wrote {args.docx}")


if __name__ == "__main__" and not HAS_STREAMLIT:
    # When run directly without streamlit installed, use CLI
    run_cli()