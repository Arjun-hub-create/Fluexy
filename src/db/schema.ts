import { pgTable, text, timestamp, jsonb } from "drizzle-orm/pg-core";

export const generations = pgTable("generations", {
  id: text("id").primaryKey().$defaultFn(() => "gen_" + Math.random().toString(36).substring(2, 15)),
  userId: text("user_id").notNull(),
  inputImageUrl: text("input_image_url"),
  layersJson: jsonb("layers_json"),
  animationPlanJson: jsonb("animation_plan_json"),
  generatedScript: text("generated_script"),
  videoOutputUrl: text("video_output_url"),
  evaluatorFeedback: text("evaluator_feedback"),
  status: text("status").default("pending"),
  createdAt: timestamp("created_at").defaultNow(),
});