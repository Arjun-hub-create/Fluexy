"use client";

import { useEffect, useState } from "react";
import { Sparkles, ArrowLeft, Clock, Layers, ChevronDown, ChevronUp } from "lucide-react";
import Link from "next/link";

interface Generation {
  id: string;
  userId: string;
  inputImageUrl: string | null;
  layersJson: {
    textLayers?: unknown[];
    objectLayers?: unknown[];
    background?: unknown;
  } | null;
  animationPlanJson: unknown | null;
  generatedScript: string | null;
  status: string | null;
  createdAt: string | null;
}

export default function HistoryPage() {
  const [generations, setGenerations] = useState<Generation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedRow, setExpandedRow] = useState<string | null>(null);

  useEffect(() => {
    async function fetchHistory() {
      try {
        const res = await fetch("/api/history");
        if (!res.ok) {
          const data = await res.json();
          throw new Error(data.error || "Failed to fetch history");
        }
        const data = await res.json();
        setGenerations(data.generations || []);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Failed to load history");
      } finally {
        setLoading(false);
      }
    }

    fetchHistory();
  }, []);

  const formatDate = (dateStr: string | null) => {
    if (!dateStr) return "—";
    const d = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - d.getTime();
    const diffMin = Math.floor(diffMs / 60000);
    if (diffMin < 1) return "Just now";
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHrs = Math.floor(diffMin / 60);
    if (diffHrs < 24) return `${diffHrs}h ago`;
    const diffDays = Math.floor(diffHrs / 24);
    if (diffDays < 7) return `${diffDays}d ago`;
    return d.toLocaleDateString();
  };

  const statusColor = (status: string | null) => {
    switch (status) {
      case "completed": return "bg-emerald-500/15 text-emerald-400 border-emerald-500/30";
      case "decomposed": return "bg-blue-500/15 text-blue-400 border-blue-500/30";
      case "pending": return "bg-amber-500/15 text-amber-400 border-amber-500/30";
      default: return "bg-slate-500/15 text-slate-400 border-slate-500/30";
    }
  };

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Header */}
      <header className="border-b border-slate-900 bg-slate-950/80 backdrop-blur-md sticky top-0 z-50">
        <div className="max-w-6xl mx-auto px-6 h-16 flex justify-between items-center">
          <div className="flex items-center gap-3">
            <Link href="/" className="flex items-center gap-3 hover:opacity-80 transition-opacity">
              <div className="p-2 bg-gradient-to-tr from-blue-600 to-indigo-500 rounded-xl shadow-lg shadow-blue-500/20">
                <Sparkles size={20} className="text-white" />
              </div>
              <span className="font-extrabold text-xl tracking-tight bg-gradient-to-r from-white via-slate-200 to-slate-400 bg-clip-text text-transparent">
                Fluexy
              </span>
            </Link>
          </div>
          <Link
            href="/"
            className="flex items-center gap-2 text-sm text-slate-400 hover:text-white transition-colors font-medium"
          >
            <ArrowLeft size={16} />
            Back to Generator
          </Link>
        </div>
      </header>

      {/* Content */}
      <div className="flex-1 max-w-5xl w-full mx-auto px-6 py-12">
        <div className="mb-8">
          <h1 className="text-3xl font-black tracking-tight">
            Generation{" "}
            <span className="bg-gradient-to-r from-blue-400 to-indigo-400 bg-clip-text text-transparent">
              History
            </span>
          </h1>
          <p className="text-slate-400 text-sm mt-2">
            All your AI-generated motion graphics, logged to the database.
          </p>
        </div>

        {loading && (
          <div className="flex flex-col items-center justify-center py-20 gap-4">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-500 flex items-center justify-center shadow-lg animate-pulse">
              <Clock className="text-white animate-spin" size={20} />
            </div>
            <p className="text-sm text-slate-400">Loading your generations...</p>
          </div>
        )}

        {error && (
          <div className="bg-red-950/20 border border-red-900/50 rounded-2xl p-6 text-center">
            <p className="text-red-400 text-sm font-semibold">❌ {error}</p>
          </div>
        )}

        {!loading && !error && generations.length === 0 && (
          <div className="flex flex-col items-center justify-center py-20 gap-4 text-center">
            <div className="p-4 rounded-full bg-slate-900 border border-slate-800">
              <Layers size={32} className="text-slate-500" />
            </div>
            <div>
              <h3 className="font-semibold text-lg text-white">No generations yet</h3>
              <p className="text-sm text-slate-400 mt-1">
                Upload an image on the{" "}
                <Link href="/" className="text-blue-400 hover:underline">home page</Link>{" "}
                to create your first video.
              </p>
            </div>
          </div>
        )}

        {!loading && !error && generations.length > 0 && (
          <div className="space-y-3">
            {/* Table Header */}
            <div className="grid grid-cols-[80px_1fr_120px_80px_80px_100px] gap-4 px-5 py-3 text-[11px] font-bold text-slate-500 uppercase tracking-wider border-b border-slate-800">
              <span>Preview</span>
              <span>Generation ID</span>
              <span>Status</span>
              <span>Texts</span>
              <span>Objects</span>
              <span>Created</span>
            </div>

            {/* Rows */}
            {generations.map((gen) => {
              const textCount = gen.layersJson?.textLayers?.length ?? 0;
              const objCount = gen.layersJson?.objectLayers?.length ?? 0;
              const isExpanded = expandedRow === gen.id;

              return (
                <div key={gen.id} className="bg-slate-900/40 border border-slate-900 rounded-xl overflow-hidden">
                  <div
                    className="grid grid-cols-[80px_1fr_120px_80px_80px_100px] gap-4 px-5 py-4 items-center cursor-pointer hover:bg-slate-900/60 transition-colors"
                    onClick={() => setExpandedRow(isExpanded ? null : gen.id)}
                  >
                    {/* Thumbnail */}
                    <div className="w-16 h-12 rounded-lg bg-slate-800 overflow-hidden border border-slate-700/50 flex-shrink-0">
                      {gen.inputImageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={gen.inputImageUrl}
                          alt="Input"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-slate-600 text-xs">—</div>
                      )}
                    </div>

                    {/* ID */}
                    <span className="text-xs font-mono text-slate-300 truncate">{gen.id}</span>

                    {/* Status Badge */}
                    <span className={`text-[11px] font-bold px-2.5 py-1 rounded-lg border w-fit ${statusColor(gen.status)}`}>
                      {gen.status || "unknown"}
                    </span>

                    {/* Text layers count */}
                    <span className="text-sm font-semibold text-slate-300">{textCount}</span>

                    {/* Object layers count */}
                    <span className="text-sm font-semibold text-slate-300">{objCount}</span>

                    {/* Created */}
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-slate-400">{formatDate(gen.createdAt)}</span>
                      {isExpanded ? <ChevronUp size={14} className="text-slate-500" /> : <ChevronDown size={14} className="text-slate-500" />}
                    </div>
                  </div>

                  {/* Expanded Detail */}
                  {isExpanded && (
                    <div className="px-5 pb-5 pt-2 border-t border-slate-850 space-y-3">
                      {gen.generatedScript && (
                        <div>
                          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Voiceover Script</span>
                          <p className="text-sm text-slate-300 italic mt-1 bg-slate-950/50 p-3 rounded-lg border border-slate-900">
                            &ldquo;{gen.generatedScript}&rdquo;
                          </p>
                        </div>
                      )}
                      {gen.animationPlanJson ? (
                        <div>
                          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Animation Plan JSON</span>
                          <pre className="text-[11px] text-slate-400 mt-1 bg-slate-950/50 p-3 rounded-lg border border-slate-900 overflow-auto max-h-48 font-mono">
                            {JSON.stringify(gen.animationPlanJson as Record<string, unknown>, null, 2)}
                          </pre>
                        </div>
                      ) : null}
                      <div className="text-[10px] text-slate-600 font-mono">
                        Full ID: {gen.id} | User: {gen.userId}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Footer */}
      <footer className="border-t border-slate-900 py-6 text-center text-xs text-slate-600 mt-auto bg-slate-950/20">
        <p>© 2026 Fluexy Motion. Powered by Next.js, Remotion, and Groq Agents.</p>
      </footer>
    </main>
  );
}
