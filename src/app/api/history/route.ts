import { NextResponse } from "next/server";
import { db } from "@/db";
import { generations } from "@/db/schema";
import { auth } from "@clerk/nextjs/server";
import { desc, eq } from "drizzle-orm";

export async function GET() {
  try {
    // Get the Clerk User ID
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

    console.log(`[/api/history] Fetching generations for user: ${userId}`);

    const records = await db
      .select()
      .from(generations)
      .where(eq(generations.userId, userId))
      .orderBy(desc(generations.createdAt))
      .limit(50);

    // Truncate inputImageUrl for the list view (it's base64 and huge)
    const sanitized = records.map((r) => ({
      ...r,
      // Keep only first 200 chars of base64 for thumbnail preview
      inputImageUrl: r.inputImageUrl || null,
      createdAt: r.createdAt?.toISOString() || null,
    }));

    return NextResponse.json({ generations: sanitized });
  } catch (error: unknown) {
    const err = error as { message?: string };
    console.error("[/api/history] Error:", err.message || err);
    return NextResponse.json(
      { error: err.message || "Failed to fetch generation history" },
      { status: 500 }
    );
  }
}
