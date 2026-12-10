"use server";
import { refresh } from "next/cache";
import { z } from "zod";
import { requireHealthConsent } from "@/lib/dal";
import { dayColor, RED_FLAGS, safetyMessage, type RedFlag } from "@/domain/safety";

const schema = z.object({
  sleepHours: z.number().min(0).max(24).nullable(),
  sleepQuality: z.number().int().min(0).max(10).nullable(),
  fatigue: z.number().int().min(0).max(10).nullable(),
  stress: z.number().int().min(0).max(10).nullable(),
  soreness: z.number().int().min(0).max(10).nullable(),
  painMax: z.number().int().min(0).max(10).nullable(),
  redFlags: z.array(z.enum(Object.keys(RED_FLAGS) as [RedFlag, ...RedFlag[]])),
  weightKg: z.number().min(25).max(350).nullable(),
});

export type CheckinResult = { ok: boolean; color?: "green" | "yellow" | "red"; reasons?: string[]; safety?: string; error?: string };

export async function submitDailyCheckin(input: z.infer<typeof schema>): Promise<CheckinResult> {
  const { supabase, userId } = await requireHealthConsent();
  const p = schema.safeParse(input);
  if (!p.success) return { ok: false, error: "Dados inválidos." };
  const d = p.data;
  const r = dayColor({ sleepHours: d.sleepHours, fatigue: d.fatigue, soreness: d.soreness, painMax: d.painMax, redFlags: d.redFlags });
  const today = new Date().toISOString().slice(0, 10);
  await supabase.from("daily_checkins").upsert(
    { user_id: userId, checkin_date: today, sleep_hours: d.sleepHours, sleep_quality: d.sleepQuality, fatigue: d.fatigue, stress: d.stress, soreness: d.soreness, pain_max: d.painMax, red_flags: r.flags, color: r.color, reasons: r.reasons },
    { onConflict: "user_id,checkin_date" },
  );
  if (d.weightKg) {
    const { data: ex } = await supabase.from("body_measurements").select("id").eq("user_id", userId).eq("measured_at", today).maybeSingle();
    if (ex) await supabase.from("body_measurements").update({ weight_kg: d.weightKg }).eq("id", ex.id).eq("user_id", userId);
    else await supabase.from("body_measurements").insert({ user_id: userId, measured_at: today, weight_kg: d.weightKg });
  }
  if (r.color === "red") {
    await supabase.from("safety_events").insert({ user_id: userId, source: "checkin", flags: r.flags, action: "block_training_today" });
    refresh();
    return { ok: true, color: "red", reasons: r.reasons, safety: safetyMessage(r.flags) };
  }
  refresh();
  return { ok: true, color: r.color, reasons: r.reasons };
}
