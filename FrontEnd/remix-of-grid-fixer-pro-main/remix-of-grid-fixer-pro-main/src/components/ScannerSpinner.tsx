export default function ScannerSpinner() {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/60 backdrop-blur-sm">
      <div className="flex flex-col items-center space-y-4 p-8 rounded-2xl bg-card border border-border shadow-2xl">
        <div className="relative w-28 h-28 rounded-2xl bg-accent/30 border-2 border-border overflow-hidden shadow-inner flex items-center justify-center">
          {/* Grid Background */}
          <div className="absolute inset-0 opacity-20 bg-[linear-gradient(to_right,#80808012_1px,transparent_1px),linear-gradient(to_bottom,#80808012_1px,transparent_1px)] bg-[size:8px_8px]" />

          {/* Document Icon */}
          <svg className="w-12 h-12 text-primary/60" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>

          {/* Scanning laser line */}
          <div className="absolute top-0 left-0 right-0 h-[2px] bg-green-500 shadow-[0_0_12px_3px_rgba(34,197,94,0.6)] animate-[scan_1.5s_ease-in-out_infinite_alternate]" />
        </div>

        <p className="text-sm font-semibold tracking-wider text-muted-foreground animate-pulse uppercase">
          Straightening & Grading...
        </p>

        <style dangerouslySetInnerHTML={{__html: `
          @keyframes scan {
            0% { transform: translateY(-4px); }
            100% { transform: translateY(112px); }
          }
        `}}/>
      </div>
    </div>
  );
}
