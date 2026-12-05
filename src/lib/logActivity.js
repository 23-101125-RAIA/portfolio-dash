import { supabase } from "../supabaseClient";

export async function logActivity({ action, entity, title, detail }) {
  try {
    const { error } = await supabase
      .from("activity_log")
      .insert({ action, entity, title, detail });
    if (error) console.warn("Activity not logged:", error.message);
  } catch (err) {
    console.warn("Activity not logged:", err.message);
  }
}