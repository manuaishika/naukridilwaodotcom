import type { SupabaseClient } from "@supabase/supabase-js";
import { rowsToProfile, type ProfileRows } from "./records";

export async function loadRows(supabase: SupabaseClient, userId: string): Promise<ProfileRows> {
  const q = (t: string) => supabase.from(t).select("*").eq("user_id", userId);
  const [profile, experiences, education, skills, projects, achievements, saved, prefs] = await Promise.all([
    supabase.from("profiles").select("*").eq("user_id", userId).maybeSingle(),
    q("experiences"), q("education"), q("skills"), q("projects"), q("achievements"), q("saved_answers"),
    supabase.from("user_preferences").select("*").eq("user_id", userId).maybeSingle(),
  ]);
  for (const r of [profile, experiences, education, skills, projects, achievements, saved, prefs]) {
    if (r.error) throw new Error(r.error.message);
  }
  return {
    profile: profile.data, experiences: experiences.data ?? [], education: education.data ?? [], skills: skills.data ?? [],
    projects: projects.data ?? [], achievements: achievements.data ?? [], saved_answers: saved.data ?? [], preferences: prefs.data,
  };
}

export async function loadProfile(supabase: SupabaseClient, userId: string) {
  return rowsToProfile(await loadRows(supabase, userId));
}
