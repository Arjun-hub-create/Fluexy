"use client";
import React, { useRef, useEffect, useState } from "react";
import { Player, PlayerRef } from "@remotion/player";
import { VideoTemplate, AnimationPlan } from "./VideoTemplate";
import { Volume2, VolumeX, Play, Pause, RotateCcw, Download, Loader2 } from "lucide-react";

interface Props {
  plan: AnimationPlan;
  imageUrl?: string | null;
}

// Utility to search for a cute / high-quality female English voice
const findCuteFemaleVoice = (voiceList: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null => {
  const preferredFemaleVoices = [
    "aria",
    "jenny",
    "samantha",
    "zira",
    "hazel",
    "google us english",
    "google uk english female",
    "female",
    "susan",
    "victoria",
  ];

  for (const pref of preferredFemaleVoices) {
    const found = voiceList.find(v => 
      v.name.toLowerCase().includes(pref) && 
      (v.lang.startsWith("en") || v.lang.startsWith("en-"))
    );
    if (found) return found;
  }

  // Fallback to any voice that contains "female"
  const anyFemale = voiceList.find(v => v.name.toLowerCase().includes("female"));
  if (anyFemale) return anyFemale;

  // Fallback to a common English voice
  const englishVoice = voiceList.find(v => v.lang.startsWith("en") || v.lang.startsWith("en-"));
  return englishVoice || voiceList[0] || null;
};

export default function VideoPreviewPlayer({ plan, imageUrl }: Props) {
  const playerRef = useRef<PlayerRef>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [voiceoverEnabled, setVoiceoverEnabled] = useState(true);
  const [speechRate, setSpeechRate] = useState(1.0);
  const [selectedVoice, setSelectedVoice] = useState<string>("");
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingProgress, setRecordingProgress] = useState(0);

  // Load browser speech synthesis voices
  useEffect(() => {
    if (typeof window === "undefined" || !window.speechSynthesis) return;

    const loadVoices = () => {
      const allVoices = window.speechSynthesis.getVoices();
      // Filter for English or Spanish voices
      const filtered = allVoices.filter(v => v.lang.startsWith("en") || v.lang.startsWith("es"));
      setVoices(filtered.length > 0 ? filtered : allVoices);

      if (filtered.length > 0 && !selectedVoice) {
        const cuteVoice = findCuteFemaleVoice(filtered.length > 0 ? filtered : allVoices);
        if (cuteVoice) {
          setSelectedVoice(cuteVoice.name);
        } else {
          setSelectedVoice(filtered[0].name);
        }
      }
    };

    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;
  }, [selectedVoice]);

  // Synchronize Speech Synthesis with Player Playback
  useEffect(() => {
    if (typeof window === "undefined" || !window.speechSynthesis) return;

    const player = playerRef.current;
    if (!player) return;

    const stopSpeech = () => {
      if (window.speechSynthesis.speaking) {
        window.speechSynthesis.cancel();
      }
    };

    const startSpeech = () => {
      stopSpeech();

      if (!voiceoverEnabled || !plan.voiceoverScript) return;

      const utterance = new SpeechSynthesisUtterance(plan.voiceoverScript);
      utteranceRef.current = utterance;

      // Find selected voice
      const voiceObj = voices.find(v => v.name === selectedVoice);
      if (voiceObj) {
        utterance.voice = voiceObj;
      }

      utterance.rate = speechRate;
      utterance.pitch = 1.15; // Slightly higher pitch for cute tone

      // Handle speech end event
      utterance.onend = () => {
        console.log("Voiceover ended.");
      };

      utterance.onerror = (e) => {
        console.error("SpeechSynthesis error:", e);
      };

      window.speechSynthesis.speak(utterance);
    };

    // Listen to play/pause state from the Player
    const handlePlay = () => {
      setIsPlaying(true);
      startSpeech();
    };

    const handlePause = () => {
      setIsPlaying(false);
      stopSpeech();
    };

    const handleSeek = () => {
      stopSpeech();
      if (player.isPlaying()) {
        startSpeech();
      }
    };

    player.addEventListener("play", handlePlay);
    player.addEventListener("pause", handlePause);
    player.addEventListener("seeked", handleSeek);

    return () => {
      stopSpeech();
      player.removeEventListener("play", handlePlay);
      player.removeEventListener("pause", handlePause);
      player.removeEventListener("seeked", handleSeek);
    };
  }, [plan.voiceoverScript, voiceoverEnabled, voices, selectedVoice, speechRate]);

  const toggleVoiceover = () => {
    setVoiceoverEnabled(!voiceoverEnabled);
    if (window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
  };

  const handlePlayPause = () => {
    const player = playerRef.current;
    if (!player) return;

    if (player.isPlaying()) {
      player.pause();
    } else {
      player.play();
    }
  };

  const handleReset = () => {
    const player = playerRef.current;
    if (!player) return;
    player.seekTo(0);
    if (window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
  };

  const totalFrames = plan.durationInSeconds * plan.fps;

  // Download video as WebM using @remotion/web-renderer
  const handleDownload = async () => {
    if (isRecording) return;

    setIsRecording(true);
    setRecordingProgress(0);

    try {
      // Dynamically import @remotion/web-renderer (ESM-only package)
      const { renderMediaOnWeb, canRenderMediaOnWeb } = await import(
        "@remotion/web-renderer"
      );

      // Check browser support (log warning instead of throwing, to bypass strict Brave Shields mock checks)
      try {
        const canRender = await canRenderMediaOnWeb({
          videoCodec: "vp8",
          container: "webm",
          width: 1280,
          height: 720,
        });
        if (!canRender.canRender) {
          console.warn("canRenderMediaOnWeb returned false:", canRender.issues);
        }
      } catch (checkErr) {
        console.warn("canRenderMediaOnWeb check errored:", checkErr);
      }

      // Track progress
      const progressInterval = setInterval(() => {
        setRecordingProgress((prev) => Math.min(prev + 0.5, 95));
      }, 200);

      const result = await renderMediaOnWeb({
        composition: {
          id: "fluexy-video",
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          component: VideoTemplate as React.FC<any>,
          durationInFrames: totalFrames,
          fps: plan.fps,
          width: 1280,
          height: 720,
        },
        inputProps: { plan, imageUrl },
        outputTarget: "arraybuffer",
        videoCodec: "vp8",
      });

      clearInterval(progressInterval);
      setRecordingProgress(98);

      const blob = await result.getBlob();
      setRecordingProgress(100);

      // Trigger download
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `fluexy-video-${Date.now()}.webm`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error("Download failed:", err);
      let errMsg = err instanceof Error ? err.message : "Unknown error";
      
      if (typeof VideoEncoder === "undefined" || typeof VideoDecoder === "undefined") {
        errMsg = "WebCodecs API is not supported or is blocked by your browser's security settings (e.g. Brave Shields). Please try Chrome or Firefox, or disable Brave Shields for localhost.";
      } else {
        errMsg += "\n\nTip: If you are using Brave, please try disabling Brave Shields (lion icon in the URL bar) or ensure Hardware Acceleration is enabled in your browser settings.";
      }

      alert("Download failed: " + errMsg);
    } finally {
      setIsRecording(false);
      setRecordingProgress(0);
    }
  };

  return (
    <div className="w-full bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-2xl flex flex-col items-center gap-6">
      {/* Header */}
      <div className="w-full flex justify-between items-center border-b border-slate-800 pb-4">
        <div>
          <h2 className="font-semibold text-white text-lg flex items-center gap-2">
            🎬 Remotion Video Preview
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Synchronized AI animations and Web Speech voiceover
          </p>
        </div>
        <button
          onClick={toggleVoiceover}
          className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
            voiceoverEnabled
              ? "bg-blue-500/10 border-blue-500/30 text-blue-400 hover:bg-blue-500/20"
              : "bg-slate-800 border-slate-700 text-slate-400 hover:bg-slate-700"
          }`}
        >
          {voiceoverEnabled ? (
            <>
              <Volume2 size={14} /> Voiceover On
            </>
          ) : (
            <>
              <VolumeX size={14} /> Voiceover Muted
            </>
          )}
        </button>
      </div>

      {/* Player Frame */}
      <div ref={containerRef} className="relative aspect-video w-full max-w-2xl bg-black rounded-xl overflow-hidden shadow-inner border border-slate-850">
        <Player
          ref={playerRef}
          component={VideoTemplate}
          inputProps={{ plan, imageUrl }}
          durationInFrames={totalFrames}
          fps={plan.fps}
          compositionWidth={1280}
          compositionHeight={720}
          style={{
            width: "100%",
            height: "100%",
          }}
          loop
        />
      </div>

      {/* Voiceover Controls */}
      {voiceoverEnabled && plan.voiceoverScript && (
        <div className="w-full bg-slate-950 p-4 border border-slate-850 rounded-xl space-y-3">
          <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-3 text-xs">
            <span className="text-slate-400 font-semibold flex items-center gap-1">
              🎙️ TTS Voiceover Script:
            </span>
            <div className="flex flex-wrap items-center gap-3">
              {/* Styled Voice selector (highly visible combobox) */}
              {voices.length > 0 && (
                <div className="flex items-center gap-1.5">
                  <span className="text-slate-500 text-[10px] uppercase font-bold tracking-wider">Voice:</span>
                  <select
                    value={selectedVoice}
                    onChange={(e) => setSelectedVoice(e.target.value)}
                    className="bg-slate-800 hover:bg-slate-700 text-slate-100 rounded-lg px-3 py-1.5 outline-none text-xs border border-slate-700 hover:border-slate-600 cursor-pointer shadow-md transition-all font-medium max-w-[200px] truncate"
                  >
                    {voices.map((v, i) => (
                      <option key={i} value={v.name}>
                        {v.name.replace("Microsoft", "MS").replace("Google", "G")}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {/* Speed rate selector */}
              <div className="flex items-center gap-1.5">
                <span className="text-slate-500 text-[10px] uppercase font-bold tracking-wider">Speed:</span>
                <select
                  value={speechRate}
                  onChange={(e) => setSpeechRate(parseFloat(e.target.value))}
                  className="bg-slate-800 hover:bg-slate-700 text-slate-100 rounded-lg px-2.5 py-1.5 outline-none text-xs border border-slate-700 hover:border-slate-600 cursor-pointer shadow-md transition-all font-medium"
                >
                  <option value="0.8">0.8x</option>
                  <option value="1.0">1.0x</option>
                  <option value="1.2">1.2x</option>
                  <option value="1.5">1.5x</option>
                </select>
              </div>
            </div>
          </div>
          <p className="text-sm text-slate-300 italic bg-slate-900/50 p-3 rounded-lg border border-slate-900 line-clamp-3">
            &ldquo;{plan.voiceoverScript}&rdquo;
          </p>
        </div>
      )}

      {/* Control Buttons */}
      <div className="flex gap-4 flex-wrap">
        <button
          onClick={handlePlayPause}
          className="flex items-center gap-2 bg-blue-600 hover:bg-blue-500 text-white font-medium py-2.5 px-6 rounded-xl shadow-lg hover:shadow-blue-500/20 active:scale-95 transition-all text-sm"
        >
          {isPlaying ? (
            <>
              <Pause size={16} fill="white" /> Pause Preview
            </>
          ) : (
            <>
              <Play size={16} fill="white" /> Play Preview
            </>
          )}
        </button>
        <button
          onClick={handleReset}
          className="flex items-center gap-2 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700/50 font-medium py-2.5 px-4 rounded-xl active:scale-95 transition-all text-sm"
        >
          <RotateCcw size={16} /> Restart
        </button>
        <button
          onClick={handleDownload}
          disabled={isRecording}
          className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium py-2.5 px-5 rounded-xl shadow-lg hover:shadow-emerald-500/20 active:scale-95 transition-all text-sm"
        >
          {isRecording ? (
            <>
              <Loader2 size={16} className="animate-spin" /> Recording {Math.round(recordingProgress)}%
            </>
          ) : (
            <>
              <Download size={16} /> Download Video
            </>
          )}
        </button>
      </div>
    </div>
  );
}
