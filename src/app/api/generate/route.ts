import Groq from "groq-sdk";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { generations } from "@/db/schema";
import { eq } from "drizzle-orm";
import { AnimationPlan } from "@/components/VideoTemplate";

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

function extractJSON(text: string): AnimationPlan | null {
  const cleaned = text.replace(/```json\s*/gi, "").replace(/```\s*/gi, "").trim();
  try {
    return JSON.parse(cleaned) as AnimationPlan;
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start !== -1 && end !== -1 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1)) as AnimationPlan;
      } catch {
        // ignore
      }
    }
  }
  return null;
}

export async function POST(req: NextRequest) {
  try {
    let body: Record<string, unknown>;
    try {
      body = (await req.json()) as Record<string, unknown>;
    } catch {
      return NextResponse.json(
        { error: "Invalid request body — expected JSON" },
        { status: 400 }
      );
    }

    const { generationId } = body;

    if (!generationId || typeof generationId !== "string") {
      return NextResponse.json(
        { error: "generationId is required and must be a string" },
        { status: 400 }
      );
    }

    console.log(`[/api/generate] Loading generation ID: ${generationId}`);

    // 1. Fetch the decomposed layers from the database
    const record = await db.query.generations.findFirst({
      where: eq(generations.id, generationId),
    });

    if (!record) {
      return NextResponse.json(
        { error: "Generation record not found" },
        { status: 404 }
      );
    }

    const layers = record.layersJson as Record<string, unknown>;
    if (!layers) {
      return NextResponse.json(
        { error: "Image layers not found for this generation. Please decompose first." },
        { status: 400 }
      );
    }

    console.log("[/api/generate] Running Plan & Code Agent...");

    // 2. Planning & Coding Agent — production-quality cinematic prompts
    const planningPrompt = `You are a world-class motion graphics director creating a premium cinematic advertisement video. Based on the visual layers below, create a clean, beautiful animation timeline.

INPUT LAYERS:
${JSON.stringify(layers, null, 2)}

RESPOND WITH ONLY a valid JSON object. No markdown, no explanation, no code blocks.

EXACT JSON STRUCTURE:
{
  "durationInSeconds": 8,
  "fps": 30,
  "background": {
    "description": "Background description",
    "dominantColor": "#0f172a",
    "gradient": null
  },
  "textLayers": [
    {
      "content": "Short Clean Text",
      "position": { "x": 10, "y": 15, "width": 80, "height": 12 },
      "fontSize": 32,
      "color": "#ffffff",
      "fontWeight": "bold",
      "animationType": "slide-in-bottom",
      "startFrame": 15,
      "durationInFrames": 20
    }
  ],
  "objectLayers": [
    {
      "description": "Logo",
      "position": { "x": 5, "y": 5, "width": 15, "height": 10 },
      "zIndex": 2,
      "animationType": "fade-in",
      "startFrame": 60,
      "durationInFrames": 20
    }
  ],
  "voiceoverScript": "A short, smooth voiceover script (20-25 words for 8 seconds)."
}

CRITICAL RULES — follow these EXACTLY:
1. TEXT CONTENT: Keep each text layer SHORT (max 5 words). If the original text is long, split it into separate layers at different Y positions. Never put a full paragraph in one layer.
2. LAYOUT: Space layers vertically with at least 15% gap between Y positions. Title at y:15-25%, subtitle at y:40-50%, CTA at y:70-80%. NEVER let layers overlap.
3. TIMING: Stagger entrances with 20-30 frame gaps. First text at frame 15, second at frame 45, objects at frame 70+. Use "slide-in-bottom" or "slide-in-left" for text; "fade-in" or "zoom-in" for objects.
4. FONT SIZES: Headlines = 32-40, subtitles = 22-28, small labels = 16-20. Never exceed fontSize 42.
5. COLORS: All text color MUST be "#ffffff" (white) because they overlay on the image.
6. OBJECT LAYERS: Keep descriptions SHORT (1-3 words like "Logo", "Product Shot", "Icon"). Position them in corners or edges, not overlapping text.
7. DURATION: Set durationInSeconds to 8 and fps to 30 (total 240 frames).
8. VOICEOVER: Write a smooth, professional script of exactly 20-25 words.
9. Return ONLY valid JSON. No text before or after.`;

    const planResponse = await groq.chat.completions.create({
      model: "meta-llama/llama-4-scout-17b-16e-instruct",
      messages: [{ role: "user", content: planningPrompt }],
      temperature: 0.15,
    });

    const planContent = planResponse.choices?.[0]?.message?.content;
    if (!planContent) {
      throw new Error("Plan agent returned empty response");
    }

    const rawPlan = extractJSON(planContent);
    if (!rawPlan) {
      console.error("[/api/generate] Plan failed to parse JSON from:", planContent);
      throw new Error("Plan agent failed to generate valid JSON");
    }

    console.log("[/api/generate] Running Evaluate Agent...");

    // 3. Evaluation Agent — strict layout enforcement
    const evaluationPrompt = `You are a strict QA agent for motion graphics. Your job is to fix and polish this animation plan to be PRODUCTION READY.

Animation Plan:
${JSON.stringify(rawPlan, null, 2)}

STRICTLY CHECK AND FIX:
1. NO OVERLAPPING: Every layer must have at least 12% vertical gap from any other layer. If two layers have y positions within 12% of each other, move one of them.
2. TEXT LENGTH: If any text layer content is longer than 5 words, split it into multiple shorter layers at different Y positions.
3. TIMING: Layers must be staggered by at least 15 frames between each startFrame. Fix any that start at the same frame.
4. FONT SIZE: Cap all fontSize at 42. Headlines should be 30-40, subtitles 20-28, labels 14-18.
5. ALL text colors must be "#ffffff".
6. durationInSeconds MUST be 8, fps MUST be 30.
7. voiceoverScript must be 20-25 words, smooth and professional.
8. Ensure startFrame + durationInFrames never exceeds 240.
9. Object layers should be in corners/edges (x < 20 or x > 70), not centered.

Return the FIXED Animation Plan as valid JSON ONLY. No markdown, no explanation.`;

    const evalResponse = await groq.chat.completions.create({
      model: "meta-llama/llama-4-scout-17b-16e-instruct",
      messages: [{ role: "user", content: evaluationPrompt }],
      temperature: 0.1,
    });

    const evalContent = evalResponse.choices?.[0]?.message?.content;
    if (!evalContent) {
      throw new Error("Evaluation agent returned empty response");
    }

    const finalPlan = extractJSON(evalContent);
    if (!finalPlan) {
      console.error("[/api/generate] Evaluation failed to parse JSON from:", evalContent);
      throw new Error("Evaluation agent failed to generate valid JSON");
    }

    // 4. Update the Neon DB record
    console.log("[/api/generate] Logging completed generation results to Neon DB...");
    await db
      .update(generations)
      .set({
        animationPlanJson: finalPlan,
        generatedScript: finalPlan.voiceoverScript || "",
        evaluatorFeedback: "Plan verified and optimized successfully.",
        status: "completed",
      })
      .where(eq(generations.id, generationId));

    console.log("[/api/generate] DB record updated successfully.");

    return NextResponse.json({
      success: true,
      animationPlan: finalPlan,
    });
  } catch (error: unknown) {
    const err = error as { status?: number; message?: string };
    console.error("[/api/generate] Orchestration Error:", err.message || err);
    return NextResponse.json(
      { error: err.message || "Failed to generate video assets. Please try again." },
      { status: 500 }
    );
  }
}
