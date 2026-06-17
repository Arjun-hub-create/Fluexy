import Groq from "groq-sdk";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { generations } from "@/db/schema";
import { auth } from "@clerk/nextjs/server";

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

// Max base64 payload size for Groq (4MB limit)
const MAX_BASE64_LENGTH = 4 * 1024 * 1024;

interface TextLayer {
  content: string;
  position: { x: number; y: number; width: number; height: number };
  fontSize: number;
  color: string;
  fontWeight?: string;
}

interface ObjectLayer {
  description: string;
  position: { x: number; y: number; width: number; height: number };
  zIndex?: number;
}

interface DecomposedResult {
  textLayers: TextLayer[];
  objectLayers: ObjectLayer[];
  background: {
    description: string;
    dominantColor: string;
    gradient?: string | null;
  };
}

function extractJSON(text: string): DecomposedResult | null {
  // Strip markdown code fences if present
  const cleaned = text.replace(/```json\s*/gi, "").replace(/```\s*/gi, "").trim();

  // Try direct parse first
  try {
    return JSON.parse(cleaned) as DecomposedResult;
  } catch {
    // Fallback: find the first { ... } block
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start !== -1 && end !== -1 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1)) as DecomposedResult;
      } catch {
        // ignore
      }
    }
  }

  // If all parsing fails, return null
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

    const imageUrl = body.imageUrl;

    if (!imageUrl || typeof imageUrl !== "string") {
      return NextResponse.json(
        { error: "imageUrl is required and must be a string" },
        { status: 400 }
      );
    }

    if (!imageUrl.startsWith("data:image/")) {
      return NextResponse.json(
        { error: "imageUrl must be a base64 data URI (data:image/...)" },
        { status: 400 }
      );
    }

    // Validate base64 isn't too large
    if (imageUrl.length > MAX_BASE64_LENGTH) {
      return NextResponse.json(
        { error: "Image is too large. Please use a smaller image (under 3MB compressed)." },
        { status: 400 }
      );
    }

    // Parse the base64 data URI
    const matches = imageUrl.match(/^data:image\/(\w+);base64,(.+)$/);
    if (!matches) {
      return NextResponse.json(
        { error: "Invalid base64 image format" },
        { status: 400 }
      );
    }

    const mimeType = `image/${matches[1]}`;
    console.log(
      `[/api/decompose] Processing ${mimeType} image using Groq, base64 length: ${imageUrl.length}`
    );

    const response = await groq.chat.completions.create({
      model: "meta-llama/llama-4-scout-17b-16e-instruct",
      messages: [
        {
          role: "user",
          content: [
            {
              type: "image_url",
              image_url: { url: imageUrl },
            },
            {
              type: "text",
              text: `You are an image analysis AI. Analyze this image and extract all visual layers.

You MUST respond with ONLY a valid JSON object. No text before or after the JSON. No markdown formatting. No explanation.

Use this exact structure:
{"textLayers":[{"content":"exact text shown","position":{"x":0,"y":0,"width":100,"height":50},"fontSize":24,"color":"#000000","fontWeight":"bold"}],"objectLayers":[{"description":"what the object is","position":{"x":0,"y":0,"width":100,"height":100},"zIndex":1}],"background":{"description":"background description","dominantColor":"#ffffff","gradient":null}}

Rules:
- Extract ALL visible text as separate textLayers
- Extract ALL distinct visual objects/icons/logos/images as objectLayers
- Position values should be approximate percentages (0-100) of the image dimensions
- dominantColor must be a valid hex color
- Return valid JSON only, nothing else`,
            },
          ],
        },
      ],
      temperature: 0.1,
    });

    const content = response.choices?.[0]?.message?.content;

    if (!content) {
      console.error("[/api/decompose] Empty response from Groq");
      return NextResponse.json(
        { error: "AI returned an empty response. Please try again." },
        { status: 502 }
      );
    }

    console.log("[/api/decompose] Raw Groq response:", content.slice(0, 300));

    const layers = extractJSON(content);

    if (!layers) {
      console.error("[/api/decompose] Failed to parse JSON from:", content);
      return NextResponse.json(
        {
          error: "AI response was not valid JSON. Please try again.",
          rawResponse: content.slice(0, 500),
        },
        { status: 502 }
      );
    }

    // Ensure required keys exist with defaults
    const safeResult = {
      textLayers: Array.isArray(layers.textLayers) ? layers.textLayers : [],
      objectLayers: Array.isArray(layers.objectLayers) ? layers.objectLayers : [],
      background: layers.background || {
        description: "Unknown background",
        dominantColor: "#ffffff",
      },
    };

    // Get the Clerk User ID with a fallback
    let userId = "local_user";
    try {
      const authResult = auth() as unknown as Record<string, unknown>;
      if (authResult && typeof authResult.then === "function") {
        const resolved = (await authResult) as Record<string, unknown>;
        userId = (resolved.userId as string) || "local_user";
      } else {
        userId = (authResult.userId as string) || "local_user";
      }
    } catch (err) {
      console.warn("Clerk auth failed, falling back to local_user:", err);
    }

    // Save initial generation log to Neon PostgreSQL via Drizzle
    console.log("[/api/decompose] Logging generation to database...");
    const [inserted] = await db.insert(generations).values({
      userId,
      inputImageUrl: imageUrl,
      layersJson: safeResult,
      status: "decomposed",
    }).returning({ id: generations.id });

    console.log("[/api/decompose] Database log created with ID:", inserted.id);

    return NextResponse.json({
      generationId: inserted.id,
      layers: safeResult
    });
  } catch (error: unknown) {
    const err = error as { status?: number; message?: string };
    console.error("[/api/decompose] Error:", err.message || err);

    if (err.status === 413 || err.message?.includes("too large")) {
      return NextResponse.json(
        { error: "Image is too large for the AI model. Please try a smaller image." },
        { status: 413 }
      );
    }

    if (err.status === 429) {
      return NextResponse.json(
        { error: "Rate limited. Please wait a moment and try again." },
        { status: 429 }
      );
    }

    return NextResponse.json(
      { error: err.message || "Failed to decompose image. Please try again." },
      { status: 500 }
    );
  }
}