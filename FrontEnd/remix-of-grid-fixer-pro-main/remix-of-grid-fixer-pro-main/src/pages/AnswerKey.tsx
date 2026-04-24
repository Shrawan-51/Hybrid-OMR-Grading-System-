import { useState } from "react";
import { computeFrontendScore, type PageResult } from "@/utils/scoring";
import { Loader2, Upload, FileCheck, Type } from "lucide-react";
// @ts-ignore - pdfjs-dist types may not be available
import * as pdfjsLib from "pdfjs-dist";
// @ts-ignore
type TextItem = { str: string; transform: number[] };

// Ensure worker version exactly matches the API version
pdfjsLib.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjsLib.version}/build/pdf.worker.min.mjs`;

interface AnswerKeyProps {
  results: Record<string, PageResult>;
  onScored: (res: Record<string, unknown>) => void;
}

export default function AnswerKey({ results, onScored }: AnswerKeyProps) {
  const pages = Object.keys(results);

  // Maps sheet codes to arrays of 180 answers
  const [keyDB, setKeyDB] = useState<Record<string, string[]>>({});
  
  // Maps each detected OMR page to its selected sheet code
  const [selections, setSelections] = useState<Record<string, string>>(
    Object.fromEntries(pages.map((p) => [p, ""]))
  );

  const [loading, setLoading] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [manualText, setManualText] = useState("");

  function parseTextForKeys(allText: string) {
    // Segment text by "Sheet Code:" or "Sheet No" etc.
    const segments = allText.split(/Sheet\s*(?:Code|No\.?|Number)[\s:]*/i);
    
    const newDB: Record<string, string[]> = { ...keyDB };

    for (let i = 1; i < segments.length; i++) {
      const segment = segments[i];
      // The sheet code/no is right at the start of the segment
      const codeMatch = segment.trim().match(/^([A-Za-z0-9]+)/);
      if (!codeMatch) continue;
      const sheetCode = codeMatch[1];

      // Ensure 180 length array default filled with blanks
      const answers: string[] = Array(180).fill("–");
      
      let matchCount = 0;
      // Match question number and option: e.g. "1) A" or "1. A" or "1 A"
      const regex = /(\d+)\s*[\)\.]?\s*([A-D])/gi;
      let match;
      while ((match = regex.exec(segment)) !== null) {
        const qNum = parseInt(match[1], 10);
        if (qNum >= 1 && qNum <= 180) {
          answers[qNum - 1] = match[2].toUpperCase();
          matchCount++;
        }
      }

      if (matchCount > 0) {
        newDB[sheetCode] = answers;
      }
    }

    const foundCount = Object.keys(newDB).length - Object.keys(keyDB).length;

    if (foundCount === 0) {
      setError("No valid answer keys found. Make sure it contains 'Sheet Code: XXX' or 'Sheet No: XXX' followed by '1) A', etc.");
    } else {
      setKeyDB(newDB);
      
      // Auto-select the first loaded sheet code if there's only one page and no selection yet
      const dbKeys = Object.keys(newDB);
      if (dbKeys.length === 1 && pages.length === 1 && !selections[pages[0]]) {
         setSelections({ [pages[0]]: dbKeys[0] });
      }
    }
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    
    setParsing(true);
    setError(null);

    try {
      let allText = "";
      if (file.type === "application/pdf") {
        const arrayBuffer = await file.arrayBuffer();
        const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
        
        for (let i = 1; i <= pdf.numPages; i++) {
          const page = await pdf.getPage(i);
          const textContent = await page.getTextContent();
          const pageText = textContent.items
            .map((item: any) => item.str)
            .join(" ");
          allText += " " + pageText;
        }

        if (!allText.trim()) {
          throw new Error("No selectable text found in the PDF. If this is a scanner image, you'll need to use OCR or paste the raw text manually on the right.");
        }
      } else {
        // Fallback for TXT files
        allText = await file.text();
      }

      parseTextForKeys(allText);
    } catch (err: any) {
      setError("Failed to parse file: " + (err?.message || "Unknown error"));
    } finally {
      setParsing(false);
      if (e.target) e.target.value = ''; // Reset input
    }
  }

  function handleManualExtract() {
    if (!manualText.trim()) return;
    setError(null);
    parseTextForKeys(manualText);
    setManualText(""); // clear after pasting
  }

  function handleScore() {
    try {
      setLoading(true);
      setError(null);
      
      const finalKeys: Record<string, string[]> = {};
      
      for (const pageKey of pages) {
        const selectedCode = selections[pageKey];
        if (selectedCode && keyDB[selectedCode]) {
          finalKeys[pageKey] = keyDB[selectedCode];
        } else {
          throw new Error(`Please assign a Sheet Code for ${pageKey.replace("_", " ").toUpperCase()}`);
        }
      }

      const scored = computeFrontendScore(results, finalKeys, "NEET");
      onScored(scored);
    } catch (e: any) {
      setError(e?.message || "Scoring failed");
    } finally {
      setLoading(false);
    }
  }

  const dbKeys = Object.keys(keyDB);
  const totalLoaded = dbKeys.length;

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div className="flex flex-col gap-1">
        <h2 className="text-xl font-bold text-foreground">Answer Key Setup</h2>
        <p className="text-sm text-muted-foreground">
          Upload your PDF/Text containing the answer keys, or Paste the text directly. We will automatically map the right key based on the Sheet Code you assign.
        </p>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        {/* Upload Zone */}
        <label
          className={`relative flex flex-col items-center justify-center p-6 border-2 border-dashed rounded-xl transition-all cursor-pointer
            ${parsing ? 'opacity-50 pointer-events-none' : 'hover:bg-accent/50'}
            ${totalLoaded > 0 ? 'border-green-500/50 bg-green-500/5' : 'border-border/60 bg-card'}
          `}
        >
          <input 
            type="file" 
            accept=".pdf,.txt" 
            onChange={handleFileUpload} 
            className="hidden" 
          />
          
          {parsing ? (
             <div className="flex flex-col items-center gap-3 text-primary">
               <Loader2 className="w-8 h-8 animate-spin" />
               <p className="text-sm font-medium">Extracting keys...</p>
             </div>
          ) : totalLoaded > 0 ? (
            <div className="flex flex-col items-center gap-2 text-green-600 dark:text-green-500">
              <FileCheck className="w-8 h-8" />
              <p className="text-sm font-bold text-center">Successfully loaded {totalLoaded} Sheet Code{totalLoaded > 1 ? 's' : ''}</p>
              <p className="text-xs opacity-80">(Click to upload more)</p>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2 text-muted-foreground text-center">
              <Upload className="w-8 h-8 mb-1 opacity-70" />
              <p className="text-sm font-semibold text-foreground">Upload PDF/TXT</p>
              <p className="text-xs">With "Sheet No: XXX" and "1) A" format</p>
            </div>
          )}
        </label>

        {/* Manual Paste Zone */}
        <div className="flex flex-col gap-2 p-4 border border-border/60 rounded-xl bg-card">
          <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Type className="w-4 h-4" />
            Paste Text Manually
          </div>
          <textarea 
            className="flex-1 w-full min-h-[80px] p-2 text-sm border rounded-md resize-none focus:ring-1 focus:ring-primary focus:outline-none"
            placeholder="Paste raw text here... (e.g. 'Sheet No: 123  1)A 2)B...')"
            value={manualText}
            onChange={(e) => setManualText(e.target.value)}
          />
          <button 
            disabled={!manualText.trim()}
            onClick={handleManualExtract}
            className="w-full py-1.5 bg-secondary text-secondary-foreground rounded-md text-xs font-medium hover:bg-secondary/80 disabled:opacity-50"
          >
            Extract from Text
          </button>
        </div>
      </div>

      {/* Pages Selection Matrix */}
      {totalLoaded > 0 && (
        <div className="space-y-4">
          <h3 className="text-sm font-bold border-b border-border pb-2">Assign Sheet Codes</h3>
          <div className="space-y-3">
            {pages.map((pageKey) => (
              <div key={pageKey} className="flex items-center justify-between p-3 rounded-lg border border-border bg-card">
                <span className="text-sm font-medium">
                  {pageKey.replace("_", " ").toUpperCase()}
                </span>
                
                <select
                  value={selections[pageKey] || ""}
                  onChange={(e) => setSelections({ ...selections, [pageKey]: e.target.value })}
                  className="px-3 py-1.5 rounded-lg border border-input bg-background text-sm font-medium
                             focus:ring-2 focus:ring-primary focus:outline-none"
                >
                  <option value="" disabled>Select Code...</option>
                  {dbKeys.map((code) => (
                    <option key={code} value={code}>
                      Code: {code}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        </div>
      )}

      {error && (
        <div className="px-4 py-3 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-sm flex items-start gap-2">
          <span className="text-base leading-none">⚠️</span>
          <p>{error}</p>
        </div>
      )}

      <button
        onClick={handleScore}
        disabled={loading || totalLoaded === 0 || Object.values(selections).some(s => !s)}
        className="w-full py-3 rounded-xl bg-primary text-primary-foreground font-medium text-sm
                   hover:bg-primary/90 active:scale-[0.98] transition-all disabled:opacity-50
                   flex items-center justify-center gap-2 mt-8"
      >
        {loading && <Loader2 className="w-4 h-4 animate-spin" />}
        {loading ? "Scoring…" : "Calculate Scores with Verified Keys"}
      </button>
    </div>
  );
}
