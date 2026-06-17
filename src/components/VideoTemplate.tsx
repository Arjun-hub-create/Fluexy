"use client";
import React from "react";
import { interpolate, useCurrentFrame, Easing } from "remotion";

export interface TextLayerAnimation {
  content: string;
  position: { x: number; y: number; width: number; height: number };
  fontSize: number;
  color: string;
  fontWeight?: string;
  animationType: "fade-in" | "slide-in-left" | "slide-in-right" | "slide-in-top" | "slide-in-bottom" | "zoom-in" | "spin-in";
  startFrame: number;
  durationInFrames: number;
}

export interface ObjectLayerAnimation {
  description: string;
  position: { x: number; y: number; width: number; height: number };
  zIndex?: number;
  animationType: "fade-in" | "slide-in-left" | "slide-in-right" | "slide-in-top" | "slide-in-bottom" | "zoom-in" | "spin-in";
  startFrame: number;
  durationInFrames: number;
}

export interface AnimationPlan {
  durationInSeconds: number;
  fps: number;
  background: {
    description: string;
    dominantColor: string;
    gradient?: string | null;
  };
  textLayers: TextLayerAnimation[];
  objectLayers: ObjectLayerAnimation[];
  voiceoverScript?: string;
}

export type VideoTemplateProps = {
  plan: AnimationPlan;
  imageUrl?: string | null;
  [key: string]: unknown;
};

// Helper: compute animation transforms for a layer
function getAnimationStyle(
  frame: number,
  startFrame: number,
  durationInFrames: number,
  animationType: string
) {
  const progress = interpolate(
    frame,
    [startFrame, startFrame + durationInFrames],
    [0, 1],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) }
  );

  const opacity = interpolate(
    frame,
    [startFrame, startFrame + Math.min(durationInFrames, 15)],
    [0, 1],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
  );

  let transform = "";

  switch (animationType) {
    case "fade-in":
      return { opacity, transform: `scale(${interpolate(progress, [0, 1], [0.95, 1])})` };
    case "slide-in-left":
      transform = `translateX(${interpolate(progress, [0, 1], [-120, 0])}px)`;
      return { opacity, transform };
    case "slide-in-right":
      transform = `translateX(${interpolate(progress, [0, 1], [120, 0])}px)`;
      return { opacity, transform };
    case "slide-in-top":
      transform = `translateY(${interpolate(progress, [0, 1], [-80, 0])}px)`;
      return { opacity, transform };
    case "slide-in-bottom":
      transform = `translateY(${interpolate(progress, [0, 1], [80, 0])}px)`;
      return { opacity, transform };
    case "zoom-in":
      transform = `scale(${interpolate(progress, [0, 1], [0.3, 1])})`;
      return { opacity, transform };
    case "spin-in":
      transform = `rotate(${interpolate(progress, [0, 1], [-180, 0])}deg) scale(${interpolate(progress, [0, 1], [0.5, 1])})`;
      return { opacity, transform };
    default:
      return { opacity, transform: "none" };
  }
}

export const VideoTemplate: React.FC<VideoTemplateProps> = ({ plan, imageUrl }) => {
  const frame = useCurrentFrame();
  const totalFrames = plan.durationInSeconds * plan.fps;

  // Ken Burns slow zoom on the hero image
  const kenBurnsScale = interpolate(frame, [0, totalFrames], [1.0, 1.15], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.quad),
  });
  const kenBurnsPanX = interpolate(frame, [0, totalFrames], [0, -30], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // Global vignette pulse
  const vignettePulse = interpolate(frame, [0, totalFrames / 2, totalFrames], [0.4, 0.6, 0.4], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // Determine background style
  const bgGradient = plan.background.gradient || plan.background.dominantColor;

  return (
    <div
      style={{
        width: 1280,
        height: 720,
        position: "relative",
        overflow: "hidden",
        background: bgGradient,
        fontFamily: "'Inter', 'Segoe UI', system-ui, sans-serif",
      }}
    >
      {/* ── Layer 0: Blurred background image fill ── */}
      {imageUrl && (
        <div
          style={{
            position: "absolute",
            inset: -40,
            zIndex: 0,
            filter: "blur(30px) brightness(0.4) saturate(1.3)",
            transform: `scale(${kenBurnsScale}) translateX(${kenBurnsPanX}px)`,
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={imageUrl}
            alt=""
            style={{ width: "100%", height: "100%", objectFit: "cover" }}
          />
        </div>
      )}

      {/* ── Layer 1: Hero image with Ken Burns ── */}
      {imageUrl && (
        <div
          style={{
            position: "absolute",
            top: "50%",
            left: "50%",
            transform: `translate(-50%, -50%) scale(${kenBurnsScale}) translateX(${kenBurnsPanX}px)`,
            zIndex: 1,
            width: "70%",
            maxHeight: "80%",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            opacity: interpolate(frame, [0, 20], [0, 1], {
              extrapolateLeft: "clamp",
              extrapolateRight: "clamp",
            }),
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={imageUrl}
            alt="Hero"
            style={{
              maxWidth: "100%",
              maxHeight: "100%",
              objectFit: "contain",
              borderRadius: 16,
              boxShadow: "0 20px 80px rgba(0,0,0,0.6), 0 0 40px rgba(99,102,241,0.3)",
              border: "2px solid rgba(255,255,255,0.1)",
            }}
          />
        </div>
      )}

      {/* ── Layer 2: Cinematic vignette overlay ── */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          zIndex: 2,
          background: `radial-gradient(ellipse at center, transparent 40%, rgba(0,0,0,${vignettePulse}) 100%)`,
          pointerEvents: "none",
        }}
      />

      {/* ── Layer 3: Animated particle sparkles ── */}
      {[...Array(8)].map((_, i) => {
        const sparkleDelay = i * 12;
        const sparkleX = 100 + i * 140;
        const sparkleOpacity = interpolate(
          frame,
          [sparkleDelay, sparkleDelay + 20, sparkleDelay + 40, sparkleDelay + 60],
          [0, 0.8, 0.8, 0],
          { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
        );
        const sparkleY = interpolate(
          frame,
          [sparkleDelay, sparkleDelay + 60],
          [680, 40],
          { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
        );
        return (
          <div
            key={`sparkle-${i}`}
            style={{
              position: "absolute",
              left: sparkleX,
              top: sparkleY,
              width: 4,
              height: 4,
              borderRadius: "50%",
              background: i % 2 === 0 ? "#818cf8" : "#f472b6",
              boxShadow: `0 0 12px ${i % 2 === 0 ? "#818cf8" : "#f472b6"}`,
              opacity: sparkleOpacity,
              zIndex: 5,
              pointerEvents: "none",
            }}
          />
        );
      })}

      {/* ── Layer 4: Animated text layers ── */}
      {plan.textLayers.map((layer, i) => {
        const animStyle = getAnimationStyle(
          frame,
          layer.startFrame,
          layer.durationInFrames,
          layer.animationType
        );

        return (
          <div
            key={`text-${i}`}
            style={{
              position: "absolute",
              left: `${layer.position.x}%`,
              top: `${layer.position.y}%`,
              width: `${layer.position.width}%`,
              zIndex: 10 + i,
              opacity: animStyle.opacity,
              transform: animStyle.transform,
              willChange: "transform, opacity",
            }}
          >
            <div
              style={{
                fontSize: Math.max(layer.fontSize * 0.7, 14),
                color: layer.color || "#ffffff",
                fontWeight: (layer.fontWeight as React.CSSProperties["fontWeight"]) || "700",
                textShadow: "0 2px 20px rgba(0,0,0,0.7), 0 0 40px rgba(0,0,0,0.3)",
                lineHeight: 1.3,
                letterSpacing: "-0.02em",
                padding: "8px 16px",
                background: "rgba(0,0,0,0.25)",
                backdropFilter: "blur(8px)",
                borderRadius: 12,
                border: "1px solid rgba(255,255,255,0.08)",
              }}
            >
              {layer.content}
            </div>
          </div>
        );
      })}

      {/* ── Layer 5: Object layers (visual cards) ── */}
      {plan.objectLayers.map((layer, i) => {
        const animStyle = getAnimationStyle(
          frame,
          layer.startFrame,
          layer.durationInFrames,
          layer.animationType
        );

        // Accent color cycling
        const accentColors = ["#818cf8", "#f472b6", "#34d399", "#fbbf24", "#60a5fa"];
        const accent = accentColors[i % accentColors.length];

        return (
          <div
            key={`obj-${i}`}
            style={{
              position: "absolute",
              left: `${layer.position.x}%`,
              top: `${layer.position.y}%`,
              width: `${layer.position.width}%`,
              height: `${layer.position.height}%`,
              zIndex: layer.zIndex || 8 + i,
              opacity: animStyle.opacity,
              transform: animStyle.transform,
              willChange: "transform, opacity",
            }}
          >
            <div
              style={{
                width: "100%",
                height: "100%",
                borderRadius: 14,
                background: `linear-gradient(135deg, ${accent}18, ${accent}08)`,
                border: `1.5px solid ${accent}40`,
                boxShadow: `0 0 24px ${accent}20, inset 0 1px 0 rgba(255,255,255,0.05)`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                padding: "10px 14px",
                backdropFilter: "blur(6px)",
              }}
            >
              <span
                style={{
                  color: "#e2e8f0",
                  fontSize: 13,
                  fontWeight: 600,
                  textAlign: "center",
                  textShadow: `0 1px 8px rgba(0,0,0,0.5)`,
                  letterSpacing: "0.02em",
                }}
              >
                {layer.description}
              </span>
            </div>
          </div>
        );
      })}

      {/* ── Layer 6: Subtle scanline overlay ── */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          zIndex: 20,
          backgroundImage:
            "repeating-linear-gradient(0deg, transparent, transparent 3px, rgba(0,0,0,0.03) 3px, rgba(0,0,0,0.03) 4px)",
          pointerEvents: "none",
        }}
      />

      {/* ── Layer 7: Bottom gradient bar ── */}
      <div
        style={{
          position: "absolute",
          bottom: 0,
          left: 0,
          right: 0,
          height: 6,
          zIndex: 25,
          background: "linear-gradient(90deg, #818cf8, #f472b6, #34d399, #fbbf24, #818cf8)",
          backgroundSize: "200% 100%",
          opacity: interpolate(frame, [0, 15], [0, 0.8], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          }),
        }}
      />
    </div>
  );
};
