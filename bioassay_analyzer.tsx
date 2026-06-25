import React, { useState, useEffect, useMemo } from 'react';
import { LineChart, Calculator, Table2, Info, FileSpreadsheet, FileText, Download } from 'lucide-react';

// Robust Welch's t-test p-value calculator using numerical integration
const calculateTTestPValue = (arr1, arr2) => {
  if (!arr1 || !arr2 || arr1.length < 2 || arr2.length < 2) return null;
  
  const mean1 = arr1.reduce((a, b) => a + b, 0) / arr1.length;
  const mean2 = arr2.reduce((a, b) => a + b, 0) / arr2.length;
  
  const var1 = arr1.reduce((a, b) => a + Math.pow(b - mean1, 2), 0) / (arr1.length - 1);
  const var2 = arr2.reduce((a, b) => a + Math.pow(b - mean2, 2), 0) / (arr2.length - 1);
  
  if (var1 === 0 && var2 === 0) return mean1 === mean2 ? 1 : 0;
  
  const n1 = arr1.length;
  const n2 = arr2.length;
  
  const t = Math.abs(mean1 - mean2) / Math.sqrt((var1 / n1) + (var2 / n2));
  if (isNaN(t)) return 1;

  const df = Math.pow((var1 / n1) + (var2 / n2), 2) / (Math.pow(var1 / n1, 2) / (n1 - 1) + Math.pow(var2 / n2, 2) / (n2 - 1));
  
  const logGamma = (z) => {
    let tmp = (z - 0.5) * Math.log(z + 4.5) - (z + 4.5);
    const ser = 1.0 + 76.18009173 / z - 86.50532033 / (z + 1.0) + 24.01409822 / (z + 2.0) - 1.231739516 / (z + 3.0) + 0.00120858003 / (z + 4.0) - 0.00000536382 / (z + 5.0);
    return tmp + Math.log(ser * Math.sqrt(2 * Math.PI));
  };
  
  let p = 0;
  const dt = 0.005;
  for (let x = t; x < 100; x += dt) {
    p += Math.pow(1 + (x * x) / df, -(df + 1) / 2) * dt;
  }
  
  const coeff = Math.exp(logGamma((df + 1) / 2) - logGamma(df / 2)) / Math.sqrt(df * Math.PI);
  return Math.min(1, 2 * p * coeff);
};

const getSignificanceStars = (p) => {
  if (p === null || isNaN(p)) return '';
  if (p < 0.0001) return '****';
  if (p < 0.001) return '***';
  if (p < 0.01) return '**';
  if (p < 0.05) return '*';
  return 'ns'; // "ns" for not significant
};

export default function App() {
  // Mock data representing the 8 rows and first 12 columns of the 96-well plate
  const initialData = `0.051\t1.810\t0.610\t0.210\t0.950\t0.850\t0.750\t0.650\t1.500\t1.600\t1.700\t1.800
0.048\t1.780\t0.590\t0.205\t0.960\t0.840\t0.760\t0.660\t1.510\t1.610\t1.710\t1.810
0.052\t1.850\t0.620\t0.215\t0.940\t0.860\t0.740\t0.640\t1.490\t1.590\t1.690\t1.790
0.049\t1.800\t0.605\t0.208\t0.955\t0.855\t0.745\t0.655\t1.505\t1.605\t1.705\t1.805
2.510\t1.120\t0.360\t0.105\t0.900\t0.800\t0.700\t1.050\t1.550\t1.650\t1.750\t0.000
2.480\t1.090\t0.345\t0.098\t0.910\t0.810\t0.710\t1.080\t1.560\t1.660\t1.760\t0.000
2.550\t1.150\t0.370\t0.102\t0.890\t0.790\t0.690\t1.020\t1.540\t1.640\t1.740\t0.000
2.490\t1.110\t0.355\t0.100\t0.905\t0.805\t0.705\t1.060\t1.555\t1.655\t1.755\t0.000`;

  const [rawData, setRawData] = useState(initialData);
  const [error, setError] = useState('');

  const processData = (text) => {
    try {
      // Parse tab or comma separated data
      const rows = text.trim().split('\n').map(row => 
        row.split(/\t|,/).map(v => parseFloat(v.trim()) || 0)
      );

      if (rows.length < 8) {
        throw new Error('Data must contain at least 8 rows (A-H).');
      }

      // Extract grouped arrays based on plate layout mapping
      // Col 1 = index 0, Col 2 = index 1, Col 3 = index 2, Col 4 = index 3
      const extract = (col, startRow, endRow) => {
        const res = [];
        for (let i = startRow; i <= endRow; i++) {
          res.push(rows[i]?.[col] || 0);
        }
        return res;
      };

      const blanks = extract(0, 0, 3); // A1-D1
      const s1 = extract(0, 4, 7);     // E1-H1
      const s2 = extract(1, 0, 3);     // A2-D2
      const s3 = extract(1, 4, 7);     // E2-H2
      const s4 = extract(2, 0, 3);     // A3-D3
      const s5 = extract(2, 4, 7);     // E3-H3
      const s6 = extract(3, 0, 3);     // A4-D4
      const s7 = extract(3, 4, 7);     // E4-H4

      const meanBlank = blanks.reduce((a, b) => a + b, 0) / blanks.length;

      // Prepare Table 1 Data
      const table1 = [];
      for (let i = 0; i < 4; i++) {
        table1.push({
          label: `Replicate ${i + 1}`,
          s1: s1[i], s2: s2[i], s3: s3[i], s4: s4[i], s5: s5[i], s6: s6[i], s7: s7[i], blank: blanks[i]
        });
      }
      // Replicating the empty 'Blank' rows seen in the user's mock Table 1
      for (let i = 0; i < 4; i++) {
        table1.push({
          label: `Blank`,
          s1: '', s2: '', s3: '', s4: '', s5: '', s6: '', s7: '', blank: ''
        });
      }

      // Utility for Table 2 Corrected values and stats
      const getCorrected = (rawArr) => {
        const corrected = rawArr.map(v => v - meanBlank);
        const avg = corrected.reduce((a, b) => a + b, 0) / corrected.length;
        const variance = corrected.reduce((a, b) => a + Math.pow(b - avg, 2), 0) / (corrected.length - 1);
        const stdDev = Math.sqrt(variance);
        return {
          rep4: corrected[3],
          rep3: corrected[2],
          rep2: corrected[1],
          rep1: corrected[0],
          avg,
          stdDev
        };
      };

      // Prepare Table 2 Data (Reversed order as requested)
      const table2 = [
        { label: 'blank', ...getCorrected(blanks) },
        { label: 'S7', ...getCorrected(s7) },
        { label: 'S6', ...getCorrected(s6) },
        { label: 'S5', ...getCorrected(s5) },
        { label: 'S4', ...getCorrected(s4) },
        { label: 'S3', ...getCorrected(s3) },
        { label: 'S2', ...getCorrected(s2) },
        { label: 'S1', ...getCorrected(s1) },
      ];

      // WLS Calculation (Weighted Least Squares)
      const conc = [1.5625, 3.125, 6.25, 12.5, 25, 50, 100]; // S7 to S1
      const stdData = [table2[1], table2[2], table2[3], table2[4], table2[5], table2[6], table2[7]];
      
      let W = 0, Wx = 0, Wy = 0, Wxx = 0, Wxy = 0;
      
      stdData.forEach((st, i) => {
        const x = conc[i];
        const y = st.avg;
        const variance = st.stdDev * st.stdDev;
        // Inverse variance weighting. Fallback to a large weight if variance is 0
        const w = variance > 0 ? 1 / variance : 1e6; 

        W += w;
        Wx += w * x;
        Wy += w * y;
        Wxx += w * x * x;
        Wxy += w * x * y;
      });

      const denominator = W * Wxx - Wx * Wx;
      const m = (W * Wxy - Wx * Wy) / denominator;
      const b = (Wy - m * Wx) / W;

      // R^2 Calculation for WLS
      const yBarW = Wy / W;
      let SS_tot = 0, SS_res = 0;
      stdData.forEach((st, i) => {
        const x = conc[i];
        const y = st.avg;
        const variance = st.stdDev * st.stdDev;
        const w = variance > 0 ? 1 / variance : 1e6;

        SS_tot += w * Math.pow(y - yBarW, 2);
        SS_res += w * Math.pow(y - (m * x + b), 2);
      });
      const r2 = 1 - (SS_res / SS_tot);

      // Table 3: Untreated Control (Just Hela)
      // Column 8 (index 7), Rows E-H (index 4-7) based on plate design
      const untreatedControl = extract(7, 4, 7); 
      const justHelaConcs = untreatedControl.map(raw => {
        // Because the standard curve was generated with background-corrected ODs,
        // we correct the raw value first before solving for x.
        const y = raw - meanBlank;
        return (y - b) / m;
      });
      
      const helaConcAvg = justHelaConcs.reduce((a, b) => a + b, 0) / justHelaConcs.length;
      const helaConcVar = justHelaConcs.reduce((a, b) => a + Math.pow(b - helaConcAvg, 2), 0) / (justHelaConcs.length - 1);
      const helaConcStd = Math.sqrt(helaConcVar);

      const table3 = {
        rawValues: untreatedControl,
        concs: justHelaConcs,
        avg: helaConcAvg,
        std: helaConcStd
      };

      // Table 4 Series: Unstim tables
      const unstimGroupsConfig = [
        { label: 'Unstim control', data: extract(4, 0, 3) },
        { label: 'Unstim AuBC7 (5)', data: extract(4, 4, 7) },
        { label: 'Unstim AuBC7 (10)', data: extract(5, 0, 3) },
        { label: 'Unstim AuFABC7 (5)', data: extract(5, 4, 7) },
        { label: 'Unstim AuFABC7 (10)', data: extract(6, 0, 3) },
        { label: 'Unstim AuMTX (5)', data: extract(6, 4, 7) },
        { label: 'Unstim AuMTX (10)', data: extract(7, 0, 3) },
      ];

      const unstimTables = unstimGroupsConfig.map(group => {
        const concs = group.data.map(raw => {
          const y = raw - meanBlank;
          return (y - b) / m;
        });
        const avg = concs.reduce((a, b) => a + b, 0) / concs.length;
        const variance = concs.reduce((a, b) => a + Math.pow(b - avg, 2), 0) / (concs.length - 1);
        const std = Math.sqrt(variance);
        
        // P-value comparing current Unstim group calculated concs vs Untreated Control (Just Hela) concs
        const pValue = calculateTTestPValue(concs, justHelaConcs);

        return {
          label: group.label,
          rawValues: group.data,
          concs,
          avg,
          std,
          pValue
        };
      });

      // Table 5 Series: Stim tables
      const stimGroupsConfig = [
        { label: 'LPS control', data: extract(8, 0, 3) },
        { label: 'stim AuBC7 (5)', data: extract(8, 4, 7) },
        { label: 'stim AuBC7 (10)', data: extract(9, 0, 3) },
        { label: 'stim AuFABC7 (5)', data: extract(9, 4, 7) },
        { label: 'stim AuFABC7 (10)', data: extract(10, 0, 3) },
        { label: 'stim AuMTX (5)', data: extract(10, 4, 7) },
        { label: 'stim AuMTX (10)', data: extract(11, 0, 3) },
      ];

      const stimTables = stimGroupsConfig.map(group => {
        const concs = group.data.map(raw => {
          const y = raw - meanBlank;
          return (y - b) / m;
        });
        const avg = concs.reduce((a, b) => a + b, 0) / concs.length;
        const variance = concs.reduce((a, b) => a + Math.pow(b - avg, 2), 0) / (concs.length - 1);
        const std = Math.sqrt(variance);
        
        // P-value comparing current Stim group calculated concs vs Untreated Control (Just Hela) concs
        const pValue = calculateTTestPValue(concs, justHelaConcs);

        return {
          label: group.label,
          rawValues: group.data,
          concs,
          avg,
          std,
          pValue
        };
      });

      setError('');
      return { table1, table2, table3, unstimTables, stimTables, meanBlank, wls: { m, b, r2 }, stdData, conc };
    } catch (err) {
      setError(err.message);
      return null;
    }
  };

  const analyzedData = useMemo(() => processData(rawData), [rawData]);

  const exportToCSV = () => {
    if (!analyzedData) return;
    const { table1, table2, table3, unstimTables, stimTables, meanBlank, wls } = analyzedData;
    let csv = "BioAssay Plate Analyzer Report\n\n";

    // Table 1
    csv += "Table 1: Raw Standards Layout\n";
    csv += "standards,S1,S2,S3,S4,S5,S6,S7,blank\n";
    table1.forEach(r => {
      csv += `${r.label},${r.s1 !== '' ? r.s1 : ''},${r.s2 !== '' ? r.s2 : ''},${r.s3 !== '' ? r.s3 : ''},${r.s4 !== '' ? r.s4 : ''},${r.s5 !== '' ? r.s5 : ''},${r.s6 !== '' ? r.s6 : ''},${r.s7 !== '' ? r.s7 : ''},${r.blank !== '' ? r.blank : ''}\n`;
    });
    csv += "\n";

    // Table 2
    csv += `Table 2: Corrected Data & Statistics (Mean Blank = ${meanBlank.toFixed(4)})\n`;
    csv += "Label,Rep 4 (Corr),Rep 3 (Corr),Rep 2 (Corr),Rep 1 (Corr),Average,Std. Dev\n";
    table2.forEach(r => {
      csv += `${r.label},${r.rep4.toFixed(4)},${r.rep3.toFixed(4)},${r.rep2.toFixed(4)},${r.rep1.toFixed(4)},${r.avg.toFixed(4)},${r.stdDev.toFixed(4)}\n`;
    });
    csv += "\n";

    // WLS
    csv += "Weighted Least Squares (WLS) Regression\n";
    csv += `Equation,y = ${wls.m.toFixed(8)}x ${wls.b >= 0 ? '+' : '-'} ${Math.abs(wls.b).toFixed(8)}\n`;
    csv += `R2,${wls.r2.toFixed(5)}\n`;
    csv += `Weighting Method,1 / Variance (1/o^2)\n\n`;

    // Table 3
    csv += "Table 3: Untreated Control (Just Hela)\n";
    csv += "Main control\n";
    csv += "Just Hela,calculated conc,ave,STD\n";
    table3.rawValues.forEach((val, i) => {
      if (i === 0) {
        csv += `${val.toFixed(3)},${table3.concs[i].toFixed(4)},${table3.avg.toFixed(4)},${table3.std.toFixed(4)}\n`;
      } else {
        csv += `${val.toFixed(3)},${table3.concs[i].toFixed(4)},,\n`;
      }
    });
    csv += "\n";

    // Table 4
    csv += "Table 4: Unstimulated Controls vs Untreated Control\n";
    unstimTables.forEach(group => {
      csv += `${group.label},calculated conc,ave,STD,T-test\n`;
      group.rawValues.forEach((val, i) => {
        if(i === 0) {
          const stars = getSignificanceStars(group.pValue);
          const pStr = group.pValue !== null ? `${group.pValue.toFixed(4)} ${stars}` : 'N/A';
          csv += `${val.toFixed(3)},${group.concs[i].toFixed(4)},${group.avg.toFixed(4)},${group.std.toFixed(4)},${pStr}\n`;
        } else {
          csv += `${val.toFixed(3)},${group.concs[i].toFixed(4)},,,\n`;
        }
      });
      csv += "\n";
    });

    // Table 5
    csv += "Table 5: Stimulated Controls vs Untreated Control\n";
    stimTables.forEach(group => {
      csv += `${group.label},calculated conc,ave,STD,T-test\n`;
      group.rawValues.forEach((val, i) => {
        if(i === 0) {
          const stars = getSignificanceStars(group.pValue);
          const pStr = group.pValue !== null ? `${group.pValue.toFixed(4)} ${stars}` : 'N/A';
          csv += `${val.toFixed(3)},${group.concs[i].toFixed(4)},${group.avg.toFixed(4)},${group.std.toFixed(4)},${pStr}\n`;
        } else {
          csv += `${val.toFixed(3)},${group.concs[i].toFixed(4)},,,\n`;
        }
      });
      csv += "\n";
    });

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'BioAssay_Report.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const exportToWord = () => {
    if (!analyzedData) return;
    const { table1, table2, table3, unstimTables, stimTables, meanBlank, wls } = analyzedData;

    // Build Table 1 Rows
    const t1Rows = table1.map(r => `<tr><td>${r.label}</td><td>${r.s1 !== '' ? r.s1.toFixed(3) : ''}</td><td>${r.s2 !== '' ? r.s2.toFixed(3) : ''}</td><td>${r.s3 !== '' ? r.s3.toFixed(3) : ''}</td><td>${r.s4 !== '' ? r.s4.toFixed(3) : ''}</td><td>${r.s5 !== '' ? r.s5.toFixed(3) : ''}</td><td>${r.s6 !== '' ? r.s6.toFixed(3) : ''}</td><td>${r.s7 !== '' ? r.s7.toFixed(3) : ''}</td><td>${r.blank !== '' ? r.blank.toFixed(3) : ''}</td></tr>`).join('');

    // Build Table 2 Rows
    const t2Rows = table2.map(r => `<tr><td>${r.label}</td><td>${r.rep4.toFixed(4)}</td><td>${r.rep3.toFixed(4)}</td><td>${r.rep2.toFixed(4)}</td><td>${r.rep1.toFixed(4)}</td><td><b>${r.avg.toFixed(4)}</b></td><td>${r.stdDev.toFixed(4)}</td></tr>`).join('');

    // Build Table 3 Rows
    const t3Rows = table3.rawValues.map((val, i) => {
      if (i === 0) return `<tr><td>${val.toFixed(3)}</td><td>${table3.concs[i].toFixed(4)}</td><td rowspan="4"><b>${table3.avg.toFixed(4)}</b></td><td rowspan="4">${table3.std.toFixed(4)}</td></tr>`;
      return `<tr><td>${val.toFixed(3)}</td><td>${table3.concs[i].toFixed(4)}</td></tr>`;
    }).join('');

    // Helper to build Tables 4 & 5 Html without nesting template literals
    const buildGroupHtml = (tables) => tables.map(group => {
      const rowsHtml = group.rawValues.map((val, i) => {
        if (i === 0) {
          const stars = getSignificanceStars(group.pValue);
          const pStr = group.pValue !== null ? `${group.pValue.toFixed(4)} ${stars}` : 'N/A';
          return `<tr><td>${val.toFixed(3)}</td><td>${group.concs[i].toFixed(4)}</td><td rowspan="4"><b>${group.avg.toFixed(4)}</b></td><td rowspan="4">${group.std.toFixed(4)}</td><td rowspan="4"><b>${pStr}</b></td></tr>`;
        }
        return `<tr><td>${val.toFixed(3)}</td><td>${group.concs[i].toFixed(4)}</td></tr>`;
      }).join('');

      return `
        <table>
          <tr><th width="20%">${group.label}</th><th width="20%">calculated conc</th><th width="20%">ave</th><th width="20%">STD</th><th width="20%">T-test</th></tr>
          ${rowsHtml}
        </table>
      `;
    }).join('');

    const unstimHtml = buildGroupHtml(unstimTables);
    const stimHtml = buildGroupHtml(stimTables);

    let html = `
      <html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
      <head>
        <title>BioAssay Report</title>
        <style>
          body { font-family: Arial, sans-serif; }
          table { border-collapse: collapse; width: 100%; margin-bottom: 20px; }
          th, td { border: 1px solid #000; padding: 6px; text-align: center; }
          th { background-color: #f2f2f2; font-weight: bold; }
          h2 { color: #2c3e50; margin-top: 30px; font-size: 16pt; }
          p { font-size: 12pt; }
          .main-header { text-align: center; color: #1a365d; }
        </style>
      </head>
      <body>
        <h1 class="main-header">BioAssay Plate Analyzer Report</h1>
        
        <h2>Table 1: Raw Standards Layout</h2>
        <table>
          <tr><th>standards</th><th>S1</th><th>S2</th><th>S3</th><th>S4</th><th>S5</th><th>S6</th><th>S7</th><th>blank</th></tr>
          ${t1Rows}
        </table>

        <h2>Table 2: Corrected Data & Statistics</h2>
        <p><strong>Mean Blank:</strong> ${meanBlank.toFixed(4)}</p>
        <table>
          <tr><th>Label</th><th>Rep 4 (Corr)</th><th>Rep 3 (Corr)</th><th>Rep 2 (Corr)</th><th>Rep 1 (Corr)</th><th>Average</th><th>Std. Dev</th></tr>
          ${t2Rows}
        </table>

        <h2>Weighted Least Squares (WLS) Regression</h2>
        <p>
          <strong>Equation:</strong> y = ${wls.m.toFixed(8)}x ${wls.b >= 0 ? '+' : '-'} ${Math.abs(wls.b).toFixed(8)}<br>
          <strong>R&sup2;:</strong> ${wls.r2.toFixed(5)}<br>
          <strong>Weighting Method:</strong> 1 / Variance (1/&sigma;&sup2;)
        </p>

        <h2>Table 3: Untreated Control (Just Hela)</h2>
        <table>
          <tr><th colspan="4">Main control</th></tr>
          <tr><th>Just Hela</th><th>calculated conc</th><th>ave</th><th>STD</th></tr>
          ${t3Rows}
        </table>

        <h2>Table 4: Unstimulated Controls vs Untreated Control</h2>
        ${unstimHtml}

        <h2>Table 5: Stimulated Controls vs Untreated Control</h2>
        ${stimHtml}
      </body>
      </html>
    `;

    const blob = new Blob([html], { type: 'application/msword' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'BioAssay_Report.doc';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 p-6 font-sans">
      <div className="max-w-6xl mx-auto space-y-6">
        
        {/* Header */}
        <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
              <Calculator className="w-6 h-6 text-blue-600" />
              BioAssay Plate Analyzer
            </h1>
            <p className="text-slate-500 mt-1">Paste your 96-well data to automatically generate standard curve tables and WLS trendline.</p>
          </div>
        </div>

        {/* Input Section */}
        <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
          <label className="block text-sm font-semibold text-slate-700 mb-2">Paste Raw Data (Excel/TSV format, starting from well A1)</label>
          <textarea
            value={rawData}
            onChange={(e) => setRawData(e.target.value)}
            className="w-full h-40 p-4 font-mono text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-slate-50"
            placeholder="Paste your data here..."
          />
          {error && <div className="mt-3 text-red-600 text-sm font-medium flex items-center gap-1"><Info className="w-4 h-4"/> {error}</div>}
        </div>

        {analyzedData && (
          <div className="space-y-6">
            
            {/* Export Toolbar */}
            <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 flex flex-wrap items-center justify-between gap-4">
              <h2 className="text-lg font-semibold text-slate-800 flex items-center gap-2">
                <Download className="w-5 h-5" />
                Export Calculations
              </h2>
              <div className="flex gap-3">
                <button 
                  onClick={exportToCSV}
                  className="flex items-center gap-2 bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  Export to Excel (CSV)
                </button>
                <button 
                  onClick={exportToWord}
                  className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors"
                >
                  <FileText className="w-4 h-4" />
                  Export to Word (DOC)
                </button>
              </div>
            </div>

            {/* Table 1: Raw Setup */}
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
              <div className="bg-blue-50 border-b border-blue-100 p-4">
                <h2 className="text-lg font-semibold text-blue-900 flex items-center gap-2">
                  <Table2 className="w-5 h-5" />
                  Table 1: Raw Standards Layout
                </h2>
              </div>
              <div className="overflow-x-auto p-4">
                <table className="w-full text-sm text-left border-collapse">
                  <thead>
                    <tr>
                      <th className="border border-slate-300 bg-white p-2 font-semibold">standards</th>
                      <th className="border border-slate-300 bg-[#93C5FD] p-2 font-semibold text-center">S1</th>
                      <th className="border border-slate-300 bg-[#93C5FD] p-2 font-semibold text-center">S2</th>
                      <th className="border border-slate-300 bg-[#93C5FD] p-2 font-semibold text-center">S3</th>
                      <th className="border border-slate-300 bg-[#93C5FD] p-2 font-semibold text-center">S4</th>
                      <th className="border border-slate-300 bg-[#93C5FD] p-2 font-semibold text-center">S5</th>
                      <th className="border border-slate-300 bg-[#93C5FD] p-2 font-semibold text-center">S6</th>
                      <th className="border border-slate-300 bg-[#93C5FD] p-2 font-semibold text-center">S7</th>
                      <th className="border border-slate-300 bg-[#93C5FD] p-2 font-semibold text-center">blank</th>
                    </tr>
                  </thead>
                  <tbody>
                    {analyzedData.table1.map((row, idx) => (
                      <tr key={idx}>
                        <td className="border border-slate-300 p-2 bg-white font-medium">{row.label}</td>
                        <td className={`border border-slate-300 p-2 text-center ${idx < 4 ? 'bg-[#3B82F6] text-white' : ''}`}>
                          {row.s1 !== '' ? row.s1.toFixed(3) : ''}
                        </td>
                        <td className={`border border-slate-300 p-2 text-center ${idx < 4 ? 'bg-[#93C5FD]' : ''}`}>
                          {row.s2 !== '' ? row.s2.toFixed(3) : ''}
                        </td>
                        <td className={`border border-slate-300 p-2 text-center ${idx < 4 ? 'bg-[#BFDBFE]' : ''}`}>
                          {row.s3 !== '' ? row.s3.toFixed(3) : ''}
                        </td>
                        <td className={`border border-slate-300 p-2 text-center ${idx < 4 ? 'bg-[#DBEAFE]' : ''}`}>
                          {row.s4 !== '' ? row.s4.toFixed(3) : ''}
                        </td>
                        <td className="border border-slate-300 p-2 text-center">{row.s5 !== '' ? row.s5.toFixed(3) : ''}</td>
                        <td className="border border-slate-300 p-2 text-center">{row.s6 !== '' ? row.s6.toFixed(3) : ''}</td>
                        <td className="border border-slate-300 p-2 text-center">{row.s7 !== '' ? row.s7.toFixed(3) : ''}</td>
                        <td className="border border-slate-300 p-2 text-center">{row.blank !== '' ? row.blank.toFixed(3) : ''}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Table 2: Corrected Data & Stats */}
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
              <div className="bg-emerald-50 border-b border-emerald-100 p-4 flex justify-between items-center">
                <h2 className="text-lg font-semibold text-emerald-900 flex items-center gap-2">
                  <Table2 className="w-5 h-5" />
                  Table 2: Corrected Data & Statistics
                </h2>
                <span className="text-sm bg-white px-3 py-1 rounded-full text-emerald-700 font-medium border border-emerald-200">
                  Mean Blank = {analyzedData.meanBlank.toFixed(4)}
                </span>
              </div>
              <div className="overflow-x-auto p-4">
                <table className="w-full text-sm text-left border-collapse">
                  <thead>
                    <tr>
                      <th className="border border-slate-300 bg-slate-100 p-2 font-semibold">Label</th>
                      <th className="border border-slate-300 bg-slate-50 p-2 font-semibold text-center">Rep 4 (Corr)</th>
                      <th className="border border-slate-300 bg-slate-50 p-2 font-semibold text-center">Rep 3 (Corr)</th>
                      <th className="border border-slate-300 bg-slate-50 p-2 font-semibold text-center">Rep 2 (Corr)</th>
                      <th className="border border-slate-300 bg-slate-50 p-2 font-semibold text-center">Rep 1 (Corr)</th>
                      <th className="border border-slate-300 bg-slate-100 p-2 font-semibold text-center">Average</th>
                      <th className="border border-slate-300 bg-slate-100 p-2 font-semibold text-center">Std. Dev</th>
                    </tr>
                  </thead>
                  <tbody>
                    {analyzedData.table2.map((row, idx) => (
                      <tr key={idx} className="hover:bg-slate-50">
                        <td className="border border-slate-300 p-2 bg-[#93C5FD] font-medium text-center">{row.label}</td>
                        <td className="border border-slate-300 p-2 text-center font-mono text-slate-700">{row.rep4.toFixed(4)}</td>
                        <td className="border border-slate-300 p-2 text-center font-mono text-slate-700">{row.rep3.toFixed(4)}</td>
                        <td className="border border-slate-300 p-2 text-center font-mono text-slate-700">{row.rep2.toFixed(4)}</td>
                        <td className="border border-slate-300 p-2 text-center font-mono text-slate-700">{row.rep1.toFixed(4)}</td>
                        <td className="border border-slate-300 p-2 text-center font-bold text-slate-800 bg-slate-50">{row.avg.toFixed(4)}</td>
                        <td className="border border-slate-300 p-2 text-center font-mono text-slate-600 bg-slate-50">{row.stdDev.toFixed(4)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* WLS Results & Chart */}
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
               <div className="bg-purple-50 border-b border-purple-100 p-4">
                <h2 className="text-lg font-semibold text-purple-900 flex items-center gap-2">
                  <LineChart className="w-5 h-5" />
                  Weighted Least Squares (WLS) Regression
                </h2>
              </div>
              <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
                
                {/* Stats Readout */}
                <div className="space-y-4">
                  <div className="bg-slate-50 p-4 rounded-lg border border-slate-200">
                    <p className="text-sm text-slate-500 font-semibold mb-1">Equation of the Line</p>
                    <p className="text-2xl font-mono text-slate-800">
                      y = {analyzedData.wls.m.toFixed(8)}x {analyzedData.wls.b >= 0 ? '+' : '-'} {Math.abs(analyzedData.wls.b).toFixed(8)}
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="bg-slate-50 p-4 rounded-lg border border-slate-200">
                      <p className="text-sm text-slate-500 font-semibold mb-1">R² Value</p>
                      <p className="text-xl font-mono text-slate-800">{analyzedData.wls.r2.toFixed(5)}</p>
                    </div>
                    <div className="bg-slate-50 p-4 rounded-lg border border-slate-200">
                      <p className="text-sm text-slate-500 font-semibold mb-1">Weighting Method</p>
                      <p className="text-sm font-mono text-slate-800 mt-2">1 / Variance (1/σ²)</p>
                    </div>
                  </div>
                </div>

                {/* Standard Curve Plot (SVG) */}
                <div className="w-full h-64 bg-white border border-slate-200 rounded-lg relative p-4 flex items-center justify-center">
                  <svg width="100%" height="100%" viewBox="0 0 400 200" className="overflow-visible">
                    {/* Axes */}
                    <line x1="40" y1="160" x2="380" y2="160" stroke="#94a3b8" strokeWidth="2" />
                    <line x1="40" y1="160" x2="40" y2="20" stroke="#94a3b8" strokeWidth="2" />
                    
                    <text x="210" y="190" textAnchor="middle" className="text-xs fill-slate-500 font-semibold">Concentration (µM)</text>
                    <text x="-90" y="15" transform="rotate(-90)" textAnchor="middle" className="text-xs fill-slate-500 font-semibold">Avg Corrected OD</text>

                    {/* Data Points and Trendline */}
                    {(() => {
                      const maxConc = 100;
                      const maxY = Math.max(...analyzedData.stdData.map(d => d.avg)) * 1.1; // Add 10% padding
                      
                      const scaleX = (x) => 40 + (x / maxConc) * 340;
                      const scaleY = (y) => 160 - (y / Math.max(0.01, maxY)) * 140;

                      // Trendline coordinates
                      const x1 = 0;
                      const y1 = analyzedData.wls.b;
                      const x2 = maxConc;
                      const y2 = analyzedData.wls.m * maxConc + analyzedData.wls.b;

                      return (
                        <>
                          <line 
                            x1={scaleX(x1)} y1={scaleY(y1)} 
                            x2={scaleX(x2)} y2={scaleY(y2)} 
                            stroke="#8b5cf6" strokeWidth="2" strokeDasharray="4" 
                          />
                          
                          {analyzedData.stdData.map((d, i) => {
                            const cx = scaleX(analyzedData.conc[i]);
                            const cy = scaleY(d.avg);
                            const errY1 = scaleY(d.avg + d.stdDev);
                            const errY2 = scaleY(d.avg - d.stdDev);

                            return (
                              <g key={i}>
                                {/* Error Bar */}
                                <line x1={cx} y1={errY1} x2={cx} y2={errY2} stroke="#334155" strokeWidth="1.5" />
                                <line x1={cx-3} y1={errY1} x2={cx+3} y2={errY1} stroke="#334155" strokeWidth="1.5" />
                                <line x1={cx-3} y1={errY2} x2={cx+3} y2={errY2} stroke="#334155" strokeWidth="1.5" />
                                {/* Point */}
                                <circle cx={cx} cy={cy} r="4" fill="#3b82f6" />
                              </g>
                            )
                          })}
                        </>
                      );
                    })()}
                  </svg>
                </div>
              </div>
            </div>

            {/* Table 3: Untreated Control */}
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
              <div className="bg-rose-50 border-b border-rose-100 p-4">
                <h2 className="text-lg font-semibold text-rose-900 flex items-center gap-2">
                  <Table2 className="w-5 h-5" />
                  Table 3: Untreated Control (Just Hela)
                </h2>
              </div>
              <div className="overflow-x-auto p-4">
                <table className="w-full text-sm text-left border-collapse border border-slate-400">
                  <thead>
                    <tr>
                      <th colSpan="4" className="border border-slate-400 bg-[#e6b8b7] p-2 text-center font-bold text-slate-900 text-base">
                        Main control
                      </th>
                    </tr>
                    <tr>
                      <th className="border border-slate-400 bg-white p-2 font-semibold w-1/4">Just Hela</th>
                      <th className="border border-slate-400 bg-white p-2 font-semibold w-1/4">calculated conc</th>
                      <th className="border border-slate-400 bg-white p-2 font-semibold w-1/4">ave</th>
                      <th className="border border-slate-400 bg-white p-2 font-semibold w-1/4">STD</th>
                    </tr>
                  </thead>
                  <tbody>
                    {analyzedData.table3.rawValues.map((val, idx) => (
                      <tr key={idx} className="hover:bg-slate-50">
                        <td className="border border-slate-400 p-2 bg-[#eef6ff] text-center font-mono text-slate-700">{val.toFixed(3)}</td>
                        <td className="border border-slate-400 p-2 text-center font-mono text-slate-700">{analyzedData.table3.concs[idx].toFixed(4)}</td>
                        {idx === 0 && (
                          <>
                            <td rowSpan="4" className="border border-slate-400 p-2 text-center align-middle font-bold text-slate-800 bg-white">
                              {analyzedData.table3.avg.toFixed(4)}
                            </td>
                            <td rowSpan="4" className="border border-slate-400 p-2 text-center align-middle font-mono text-slate-600 bg-white">
                              {analyzedData.table3.std.toFixed(4)}
                            </td>
                          </>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Table 4 Series: Unstim Controls */}
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
              <div className="bg-orange-50 border-b border-orange-100 p-4">
                <h2 className="text-lg font-semibold text-orange-900 flex items-center gap-2">
                  <Table2 className="w-5 h-5" />
                  Table 4: Unstimulated Controls vs Untreated Control
                </h2>
              </div>
              <div className="p-4 space-y-6">
                {analyzedData.unstimTables.map((group, groupIdx) => (
                  <table key={groupIdx} className="w-full text-sm text-left border-collapse border border-slate-400">
                    <thead>
                      <tr>
                        <th className="border border-slate-400 bg-white p-2 font-semibold w-[20%]">{group.label}</th>
                        <th className="border border-slate-400 bg-white p-2 font-semibold w-[20%]">calculated conc</th>
                        <th className="border border-slate-400 bg-white p-2 font-semibold w-[20%]">ave</th>
                        <th className="border border-slate-400 bg-white p-2 font-semibold w-[20%]">STD</th>
                        <th className="border border-slate-400 bg-white p-2 font-semibold w-[20%]">T-test</th>
                      </tr>
                    </thead>
                    <tbody>
                      {group.rawValues.map((val, idx) => (
                        <tr key={idx} className="hover:bg-slate-50">
                          <td className="border border-slate-400 p-2 bg-[#eef6ff] text-center font-mono text-slate-700">{val.toFixed(3)}</td>
                          <td className="border border-slate-400 p-2 text-center font-mono text-slate-700">{group.concs[idx].toFixed(4)}</td>
                          {idx === 0 && (
                            <>
                              <td rowSpan="4" className="border border-slate-400 p-2 text-center align-middle font-bold text-slate-800 bg-white">
                                {group.avg.toFixed(4)}
                              </td>
                              <td rowSpan="4" className="border border-slate-400 p-2 text-center align-middle font-mono text-slate-600 bg-white">
                                {group.std.toFixed(4)}
                              </td>
                              <td rowSpan="4" className="border border-slate-400 p-2 text-center align-middle font-mono font-bold text-slate-800 bg-white">
                                {group.pValue !== null ? (
                                  <div className="flex flex-col items-center justify-center">
                                    <span>{group.pValue.toFixed(4)}</span>
                                    <span className="text-rose-600 text-lg leading-none mt-1">{getSignificanceStars(group.pValue)}</span>
                                  </div>
                                ) : 'N/A'}
                              </td>
                            </>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ))}
              </div>
            </div>

            {/* Table 5 Series: Stim Controls */}
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
              <div className="bg-teal-50 border-b border-teal-100 p-4">
                <h2 className="text-lg font-semibold text-teal-900 flex items-center gap-2">
                  <Table2 className="w-5 h-5" />
                  Table 5: Stimulated Controls vs Untreated Control
                </h2>
              </div>
              <div className="p-4 space-y-6">
                {analyzedData.stimTables.map((group, groupIdx) => (
                  <table key={groupIdx} className="w-full text-sm text-left border-collapse border border-slate-400">
                    <thead>
                      <tr>
                        <th className="border border-slate-400 bg-white p-2 font-semibold w-[20%]">{group.label}</th>
                        <th className="border border-slate-400 bg-white p-2 font-semibold w-[20%]">calculated conc</th>
                        <th className="border border-slate-400 bg-white p-2 font-semibold w-[20%]">ave</th>
                        <th className="border border-slate-400 bg-white p-2 font-semibold w-[20%]">STD</th>
                        <th className="border border-slate-400 bg-white p-2 font-semibold w-[20%]">T-test</th>
                      </tr>
                    </thead>
                    <tbody>
                      {group.rawValues.map((val, idx) => (
                        <tr key={idx} className="hover:bg-slate-50">
                          <td className="border border-slate-400 p-2 bg-[#eef6ff] text-center font-mono text-slate-700">{val.toFixed(3)}</td>
                          <td className="border border-slate-400 p-2 text-center font-mono text-slate-700">{group.concs[idx].toFixed(4)}</td>
                          {idx === 0 && (
                            <>
                              <td rowSpan="4" className="border border-slate-400 p-2 text-center align-middle font-bold text-slate-800 bg-white">
                                {group.avg.toFixed(4)}
                              </td>
                              <td rowSpan="4" className="border border-slate-400 p-2 text-center align-middle font-mono text-slate-600 bg-white">
                                {group.std.toFixed(4)}
                              </td>
                              <td rowSpan="4" className="border border-slate-400 p-2 text-center align-middle font-mono font-bold text-slate-800 bg-white">
                                {group.pValue !== null ? (
                                  <div className="flex flex-col items-center justify-center">
                                    <span>{group.pValue.toFixed(4)}</span>
                                    <span className="text-rose-600 text-lg leading-none mt-1">{getSignificanceStars(group.pValue)}</span>
                                  </div>
                                ) : 'N/A'}
                              </td>
                            </>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ))}
              </div>
            </div>

          </div>
        )}
      </div>
    </div>
  );
}