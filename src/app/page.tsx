"use client";
import { useState, useCallback, useEffect, useRef } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import ImageUploader from "@/components/ImageUploader";
import { UserButton, useUser } from "@clerk/nextjs";
import { AnimationPlan } from "@/components/VideoTemplate";
import { Loader2, Sparkles, Layers, Wand2, RefreshCw, Clock, History } from "lucide-react";

// Dynamically import the Remotion Player component to avoid SSR crashes
const VideoPreviewPlayer = dynamic(
  () => import("@/components/VideoPreviewPlayer"),
  { ssr: false, loading: () => <div className="w-full aspect-video bg-slate-900 rounded-2xl animate-pulse flex items-center justify-center text-slate-500 text-sm">Loading video player...</div> }
);

type PipelineStep = "idle" | "decomposing" | "generating" | "ready" | "error";

interface LayerData {
  textLayers: Array<{
    content: string;
    position: { x: number; y: number; width: number; height: number };
    fontSize: number;
    color: string;
    fontWeight?: string;
  }>;
  objectLayers: Array<{
    description: string;
    position: { x: number; y: number; width: number; height: number };
    zIndex?: number;
  }>;
  background: {
    description: string;
    dominantColor: string;
    gradient?: string | null;
  };
}

export default function Home() {
  const { user } = useUser();
  const [step, setStep] = useState<PipelineStep>("idle");
  const [layers, setLayers] = useState<LayerData | null>(null);
  const [animationPlan, setAnimationPlan] = useState<AnimationPlan | null>(null);
  const [generationId, setGenerationId] = useState<string | null>(null);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retryCountdown, setRetryCountdown] = useState<number>(0);
  const [isRateLimited, setIsRateLimited] = useState(false);
  const countdownRef = useRef<NodeJS.Timeout | null>(null);

  // Countdown timer for rate limit retry
  useEffect(() => {
    if (retryCountdown <= 0) {
      setIsRateLimited(false);
      if (countdownRef.current) clearInterval(countdownRef.current);
      return;
    }
    countdownRef.current = setInterval(() => {
      setRetryCountdown((prev) => prev - 1);
    }, 1000);
    return () => { if (countdownRef.current) clearInterval(countdownRef.current); };
  }, [retryCountdown]);


  const handleUpload = useCallback(async (base64Url: string) => {
    setStep("decomposing");
    setError(null);
    setLayers(null);
    setAnimationPlan(null);
    setGenerationId(null);

    let currentGenId: string | null = null;

    try {
      // Step 1: Decompose
      console.log("Starting Decompose step...");
      const decompRes = await fetch("/api/decompose", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageUrl: base64Url }),
      });

      const decompContentType = decompRes.headers.get("content-type") || "";
      if (!decompContentType.includes("application/json")) {
        throw new Error("Server returned HTML instead of JSON for decompose. (Auth or router issue)");
      }

      const decompData = await decompRes.json();
      if (!decompRes.ok) {
        throw new Error(decompData.error || "Failed to decompose image layers");
      }

      setLayers(decompData.layers);
      setGenerationId(decompData.generationId);
      currentGenId = decompData.generationId;

      // Step 2: Generate Timeline Animation
      setStep("generating");
      console.log("Starting Generate step for ID:", currentGenId);

      const genRes = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ generationId: currentGenId }),
      });

      const genContentType = genRes.headers.get("content-type") || "";
      if (!genContentType.includes("application/json")) {
        throw new Error("Server returned HTML instead of JSON for generate.");
      }

      const genData = await genRes.json();
      if (!genRes.ok) {
        throw new Error(genData.error || "Failed to generate video timeline plan");
      }

      setAnimationPlan(genData.animationPlan);
      setStep("ready");
    } catch (err: unknown) {
      console.error("Pipeline failure:", err);
      const errorMsg = err instanceof Error ? err.message : "An unexpected error occurred in the pipeline";
      setError(errorMsg);
      setStep("error");

      // Start countdown if rate limited
      if (errorMsg.includes("Rate limited") || errorMsg.includes("429")) {
        setIsRateLimited(true);
        setRetryCountdown(30);
      }
    }

  }, []);

  const handleReset = () => {
    setStep("idle");
    setLayers(null);
    setAnimationPlan(null);
    setGenerationId(null);
    setError(null);
    setSelectedImage(null);
  };


  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Top Header */}
      <header className="border-b border-slate-900 bg-slate-950/80 backdrop-blur-md sticky top-0 z-50">
        <div className="max-w-6xl mx-auto px-6 h-16 flex justify-between items-center">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-gradient-to-tr from-blue-600 to-indigo-500 rounded-xl shadow-lg shadow-blue-500/20">
              <Sparkles size={20} className="text-white" />
            </div>
            <div>
              <span className="font-extrabold text-xl tracking-tight bg-gradient-to-r from-white via-slate-200 to-slate-400 bg-clip-text text-transparent">
                Fluexy
              </span>
              <span className="text-[10px] text-blue-500 font-bold ml-1.5 uppercase tracking-wider bg-blue-500/10 px-1.5 py-0.5 rounded">
                Beta
              </span>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <Link
              href="/history"
              className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-white transition-colors font-medium px-3 py-1.5 rounded-lg hover:bg-slate-800/50"
            >
              <History size={14} />
              History
            </Link>
            {user && (
              <span className="text-xs text-slate-400 font-medium hidden sm:inline">
                Welcome, {user.firstName || user.username}
              </span>
            )}
            <UserButton />
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <div className="flex-1 max-w-5xl w-full mx-auto px-6 py-12 flex flex-col gap-10">
        {/* Pitch Hero Section */}
        <section className="text-center space-y-3">
          <h1 className="text-4xl md:text-5xl font-black tracking-tight leading-tight">
            Animate Banners into{" "}
            <span className="bg-gradient-to-r from-blue-400 via-indigo-400 to-purple-400 bg-clip-text text-transparent">
              Motion Graphics
            </span>
          </h1>
          <p className="text-slate-400 max-w-xl mx-auto text-sm md:text-base font-light">
            Upload any promotional image. Our multi-agent LLM decomposes elements, builds layout keyframes, generates voiceovers, and compiles your video automatically.
          </p>
        </section>

        {/* Pipeline Progress Stepper */}
        {step !== "idle" && (
          <div className="w-full max-w-3xl mx-auto bg-slate-900/40 border border-slate-900 rounded-2xl p-6 backdrop-blur">
            <div className="flex justify-between items-center mb-6">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                Pipeline Progress
              </span>
              {step !== "ready" && step !== "error" && (
                <span className="text-xs font-medium text-blue-400 flex items-center gap-1.5 animate-pulse">
                  <Loader2 size={12} className="animate-spin" /> Agents working...
                </span>
              )}
            </div>
            
            <div className="grid grid-cols-4 gap-4 text-center">
              {/* Step 1: Decomposing */}
              <div className="space-y-2">
                <div className={`h-2 rounded-full transition-all duration-500 ${
                  step === "decomposing" ? "bg-blue-500 shadow-lg shadow-blue-500/20" : 
                  step === "generating" || step === "ready" ? "bg-emerald-500" : "bg-slate-800"
                }`} />
                <span className={`text-[11px] font-bold block ${
                  step === "decomposing" ? "text-blue-400" :
                  step === "generating" || step === "ready" ? "text-emerald-400" : "text-slate-500"
                }`}>
                  Decomposing
                </span>
              </div>

              {/* Step 2: Planning */}
              <div className="space-y-2">
                <div className={`h-2 rounded-full transition-all duration-500 ${
                  step === "generating" ? "bg-indigo-500 shadow-lg shadow-indigo-500/20" :
                  step === "ready" ? "bg-emerald-500" : "bg-slate-800"
                }`} />
                <span className={`text-[11px] font-bold block ${
                  step === "generating" ? "text-indigo-400" :
                  step === "ready" ? "text-emerald-400" : "text-slate-500"
                }`}>
                  Planning Sequence
                </span>
              </div>

              {/* Step 3: Coding CSS */}
              <div className="space-y-2">
                <div className={`h-2 rounded-full transition-all duration-500 ${
                  step === "generating" ? "bg-purple-500 shadow-lg shadow-purple-500/20 animate-pulse" :
                  step === "ready" ? "bg-emerald-500" : "bg-slate-800"
                }`} />
                <span className={`text-[11px] font-bold block ${
                  step === "generating" ? "text-purple-400" :
                  step === "ready" ? "text-emerald-400" : "text-slate-500"
                }`}>
                  Coding Layout
                </span>
              </div>

              {/* Step 4: Preview Ready */}
              <div className="space-y-2">
                <div className={`h-2 rounded-full transition-all duration-500 ${
                  step === "ready" ? "bg-emerald-500 shadow-lg shadow-emerald-500/20" : "bg-slate-800"
                }`} />
                <span className={`text-[11px] font-bold block ${
                  step === "ready" ? "text-emerald-400" : "text-slate-500"
                }`}>
                  Completed
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Interactive Workspace Area */}
        <section className="flex-1 flex flex-col gap-6">
          {step === "idle" && (
            <div className="max-w-2xl w-full mx-auto space-y-6">
              <ImageUploader onImageSelected={(url) => setSelectedImage(url)} previewUrl={selectedImage} />
              {selectedImage && (
                <button
                  onClick={() => handleUpload(selectedImage)}
                  className="w-full bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-semibold py-3.5 px-6 rounded-xl shadow-lg shadow-blue-500/25 hover:shadow-blue-500/40 active:scale-[0.98] transition-all text-sm flex items-center justify-center gap-2"
                >
                  <Wand2 size={16} /> Analyze Image & Generate Video
                </button>
              )}
            </div>
          )}


          {/* Stepper Loaders */}
          {step === "decomposing" && (
            <div className="flex flex-col items-center justify-center py-20 gap-4 text-center">
              <div className="relative flex items-center justify-center">
                <div className="absolute w-16 h-16 rounded-full border-4 border-blue-500/20 animate-ping" />
                <div className="w-12 h-12 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-500 flex items-center justify-center shadow-lg shadow-blue-500/30 animate-pulse">
                  <Layers className="text-white animate-spin duration-3000" size={24} />
                </div>
              </div>
              <div>
                <h3 className="font-semibold text-lg text-white">Decomposing Image Layers</h3>
                <p className="text-sm text-slate-400 max-w-sm mt-1">
                  AI is analyzing and segmentation-tagging texts, background patterns, and key visual objects...
                </p>
              </div>
            </div>
          )}

          {step === "generating" && (
            <div className="flex flex-col items-center justify-center py-20 gap-4 text-center">
              <div className="relative flex items-center justify-center">
                <div className="absolute w-16 h-16 rounded-full border-4 border-indigo-500/20 animate-ping" />
                <div className="w-12 h-12 rounded-xl bg-gradient-to-tr from-indigo-600 to-purple-500 flex items-center justify-center shadow-lg shadow-indigo-500/30 animate-pulse">
                  <Wand2 className="text-white" size={24} />
                </div>
              </div>
              <div>
                <h3 className="font-semibold text-lg text-white">Generating Motion Plan</h3>
                <p className="text-sm text-slate-400 max-w-sm mt-1">
                  Orchestrating Group, Plan, Code and Evaluation agents to compile the Remotion timeline...
                </p>
              </div>
            </div>
          )}

          {/* Error Output Card */}
          {step === "error" && (
            <div className="max-w-md w-full mx-auto bg-red-950/20 border border-red-900/50 rounded-2xl p-6 text-center space-y-4">
              <p className="text-red-400 text-sm font-semibold">❌ Generation Failed</p>
              <p className="text-xs text-red-500 bg-red-950/30 p-3 rounded-lg border border-red-950 max-h-36 overflow-auto font-mono">
                {error}
              </p>

              {/* Rate limit retry with countdown */}
              {isRateLimited && retryCountdown > 0 && (
                <div className="flex items-center justify-center gap-2 text-amber-400 text-xs font-medium bg-amber-500/10 border border-amber-500/20 p-3 rounded-lg">
                  <Clock size={14} className="animate-pulse" />
                  Rate limited — retry available in {retryCountdown}s
                </div>
              )}

              {/* Image too large suggestion */}
              {error?.includes("too large") && (
                <div className="text-xs text-blue-400 bg-blue-500/10 border border-blue-500/20 p-3 rounded-lg">
                  💡 Try compressing your image or use a smaller file (under 3MB).
                </div>
              )}

              <div className="flex gap-3">
                {/* Retry from last step if decompose succeeded */}
                {generationId && layers && (
                  <button
                    onClick={() => {
                      setStep("generating");
                      setError(null);
                      fetch("/api/generate", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ generationId }),
                      })
                        .then(async (res) => {
                          const data = await res.json();
                          if (!res.ok) throw new Error(data.error || "Generation failed");
                          setAnimationPlan(data.animationPlan);
                          setStep("ready");
                        })
                        .catch((e) => {
                          setError(e.message);
                          setStep("error");
                        });
                    }}
                    disabled={isRateLimited && retryCountdown > 0}
                    className="flex-1 flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-medium py-2 rounded-xl transition-all text-xs"
                  >
                    <Wand2 size={14} /> Retry Generation
                  </button>
                )}
                <button
                  onClick={handleReset}
                  className="flex-1 flex items-center justify-center gap-2 bg-slate-800 hover:bg-slate-700 text-white font-medium py-2 rounded-xl transition-all text-xs"
                >
                  <RefreshCw size={14} /> Try Another Image
                </button>
              </div>
            </div>
          )}

          {/* Ready State: Video Preview Player & Layer Summary */}
          {step === "ready" && animationPlan && (
            <div className="w-full flex flex-col lg:flex-row gap-8 items-start">
              {/* Left Side: Video Preview Player */}
              <div className="flex-1 w-full">
                <VideoPreviewPlayer plan={animationPlan} imageUrl={selectedImage} />
                <div className="mt-4 flex gap-4">
                  <button
                    onClick={handleReset}
                    className="flex-1 flex items-center justify-center gap-2 bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800 py-3 rounded-xl active:scale-98 transition-all text-sm font-semibold"
                  >
                    <RefreshCw size={16} /> Create Another Video
                  </button>
                </div>
              </div>

              {/* Right Side: Detected Layers Inspection Card */}
              <div className="w-full lg:w-80 bg-slate-900/40 border border-slate-900 rounded-2xl p-6 backdrop-blur flex flex-col gap-5">
                <div>
                  <h3 className="font-semibold text-white text-md">🎬 Asset Library</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Decomposed layers and coordinates
                  </p>
                </div>

                {/* Text Layers */}
                <div className="space-y-2">
                  <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                    Text Layers ({layers?.textLayers?.length ?? 0})
                  </h4>
                  {layers?.textLayers && layers.textLayers.length > 0 ? (
                    <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                      {layers.textLayers.map((l, i) => (
                        <div key={i} className="text-xs bg-slate-950 p-2 border border-slate-850 rounded-lg flex items-center justify-between">
                          <span className="truncate text-slate-300 font-medium pr-2" title={l.content}>
                            {l.content}
                          </span>
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0 border border-slate-800"
                            style={{ backgroundColor: l.color }}
                            title={l.color}
                          />
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-600">No text elements found</p>
                  )}
                </div>

                {/* Object Layers */}
                <div className="space-y-2">
                  <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                    Object Layers ({layers?.objectLayers?.length ?? 0})
                  </h4>
                  {layers?.objectLayers && layers.objectLayers.length > 0 ? (
                    <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                      {layers.objectLayers.map((l, i) => (
                        <div key={i} className="text-xs bg-slate-950 p-2 border border-slate-850 rounded-lg flex items-center gap-1.5">
                          <span className="text-slate-500">•</span>
                          <span className="truncate text-slate-300 font-medium" title={l.description}>
                            {l.description}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-600">No objects elements found</p>
                  )}
                </div>

                {/* Background Details */}
                <div className="space-y-2 border-t border-slate-850 pt-4">
                  <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                    Background Color
                  </h4>
                  <div className="flex items-center gap-3 bg-slate-950 p-2.5 border border-slate-850 rounded-lg">
                    <span
                      className="w-7 h-7 rounded border border-slate-800 shrink-0"
                      style={{ backgroundColor: layers?.background?.dominantColor || "#ffffff" }}
                    />
                    <div>
                      <p className="text-xs font-mono font-bold text-slate-300">
                        {layers?.background?.dominantColor || "#ffffff"}
                      </p>
                      <p className="text-[10px] text-slate-500 truncate max-w-[150px]" title={layers?.background?.description}>
                        {layers?.background?.description || "Dominant color background"}
                      </p>
                    </div>
                  </div>
                </div>

                {/* DB Generation ID details */}
                <div className="text-[10px] text-slate-600 border-t border-slate-850 pt-4 flex flex-col gap-0.5 font-mono">
                  <span>Gen ID: {generationId}</span>
                  <span>Status: Completed</span>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Footer */}
      <footer className="border-t border-slate-900 py-6 text-center text-xs text-slate-600 mt-auto bg-slate-950/20">
        <p>© 2026 Fluexy Motion. Powered by Next.js, Remotion, and Groq Agents.</p>
      </footer>
    </main>
  );
}