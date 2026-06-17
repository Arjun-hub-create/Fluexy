"use client";
import { useState, useRef, useCallback, useEffect } from "react";
import { UploadCloud } from "lucide-react";

interface Props {
  onImageSelected: (base64Url: string) => void;
  disabled?: boolean;
  previewUrl?: string | null;
}

// Read image as Data URL using FileReader (very robust, zero-lag, no layout blocks)
function readFileAsDataURL(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Failed to read file as data URL"));
      }
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

// Compress image using canvas to keep base64 payload manageable for the API (under 4MB)
function compressImage(file: File, maxWidth = 1024, quality = 0.7): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new window.Image();
    const url = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(url);

      let width = img.width;
      let height = img.height;

      // Scale down if wider than maxWidth
      if (width > maxWidth) {
        height = Math.round((height * maxWidth) / width);
        width = maxWidth;
      }

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;

      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("Could not get canvas context"));
        return;
      }

      ctx.drawImage(img, 0, 0, width, height);

      // Use JPEG for smaller size, PNG if the original is PNG and small enough
      const mimeType = file.type === "image/png" && file.size < 500_000
        ? "image/png"
        : "image/jpeg";

      const base64 = canvas.toDataURL(mimeType, quality);
      resolve(base64);
    };

    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Failed to load image for compression"));
    };

    img.src = url;
  });
}

export default function ImageUploader({ onImageSelected, disabled, previewUrl }: Props) {
  const [preview, setPreview] = useState<string | null>(previewUrl || null);
  const [processing, setProcessing] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Sync internal preview state with parent previewUrl prop
  useEffect(() => {
    setPreview(previewUrl || null);
  }, [previewUrl]);

  const processFile = useCallback(async (file: File) => {
    if (!file.type.startsWith("image/")) {
      alert("Please select an image file");
      return;
    }

    setProcessing(true);
    try {
      // 1. Read file as Data URL immediately (zero lag, displays preview instantly)
      const originalDataUrl = await readFileAsDataURL(file);
      setPreview(originalDataUrl);

      // 2. Compress the image in the background to ensure it is safe for the API payload
      let finalBase64 = originalDataUrl;
      if (file.size > 800_000) {
        try {
          finalBase64 = await compressImage(file);
        } catch (compressErr) {
          console.warn("Image compression failed, using original base64:", compressErr);
        }
      }
      onImageSelected(finalBase64);
    } catch (err) {
      console.error("Image processing error:", err);
      alert("Failed to process image. Please try another file.");
    } finally {
      setProcessing(false);
    }
  }, [onImageSelected]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    // Clear input value immediately so re-selecting same file works
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
    
    await processFile(file);
  };

  const handleDrop = useCallback(async (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    if (disabled) return;
    const file = e.dataTransfer.files?.[0];
    if (file) await processFile(file);
  }, [processFile, disabled]);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    if (disabled) return;
    setDragOver(true);
  }, [disabled]);

  const handleDragLeave = useCallback(() => {
    setDragOver(false);
  }, []);

  const handleContainerClick = () => {
    if (disabled || processing) return;
    fileInputRef.current?.click();
  };

  return (
    <div
      onClick={handleContainerClick}
      className={`relative flex flex-col items-center justify-center gap-6 p-8 border-2 border-dashed rounded-2xl cursor-pointer transition-all duration-300 bg-slate-900/80 backdrop-blur-md min-h-[240px] w-full text-center shadow-[0_0_35px_rgba(59,130,246,0.12)] ${
        dragOver
          ? "border-blue-400 bg-blue-950/30 shadow-lg shadow-blue-500/20 scale-[1.01]"
          : "border-slate-600/80 hover:border-blue-500 hover:bg-slate-900 hover:shadow-[0_0_35px_rgba(59,130,246,0.2)]"
      } ${disabled ? "opacity-40 pointer-events-none" : ""}`}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* Completely hidden input field for security and cross-browser consistency */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileChange}
        className="hidden"
        disabled={disabled}
      />

      {/* Visual content container */}
      <div className="flex flex-col items-center justify-center gap-4 w-full select-none">
        {preview ? (
          <div className="relative group w-full flex justify-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={preview}
              alt="Preview"
              className="rounded-xl object-contain max-h-60 max-w-full shadow-2xl border border-slate-700/50 transition-all duration-300 group-hover:scale-[1.02]"
            />
          </div>
        ) : (
          <div className="p-4 rounded-full bg-slate-800/80 border border-slate-700 text-blue-400 group-hover:text-blue-300 transition-colors shadow-inner flex items-center justify-center">
            <UploadCloud size={32} />
          </div>
        )}

        <div className="flex flex-col items-center gap-2">
          <span className="bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white px-5 py-2.5 rounded-xl text-xs font-semibold shadow-lg shadow-blue-500/25 border border-blue-400/20 transition-all">
            {preview ? "Change Image File" : "Choose Image File"}
          </span>
        </div>

        {processing && (
          <p className="text-xs text-blue-400 animate-pulse font-medium">Compressing and processing image...</p>
        )}

        <p className="text-xs text-slate-400 font-medium">
          Drag and drop your poster, banner or ad image here (or click anywhere to browse)
        </p>
      </div>
    </div>
  );
}