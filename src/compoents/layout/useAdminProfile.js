import { useEffect, useState } from "react";
import { supabase } from "../../supabaseClient";

const listeners = new Set();
let cache = null;

function emit(value) {
  cache = value;
  listeners.forEach((fn) => fn(value));
}

export async function loadAdminProfile() {
  const { data: auth } = await supabase.auth.getUser();
  const user = auth && auth.user;
  if (!user) return null;
  const { data } = await supabase
    .from("admin_profile")
    .select("*")
    .eq("user_id", user.id)
    .maybeSingle();
  const value = {
    user_id: user.id,
    email: user.email,
    last_sign_in_at: user.last_sign_in_at,
    full_name: (data && data.full_name) || "Raia Yakout",
    role: (data && data.role) || "Lead Curator",
    admin_label: (data && data.admin_label) || "Admin #1",
    avatar_url: (data && data.avatar_url) || "",
  };
  emit(value);
  return value;
}

export function setAdminProfile(patch) {
  emit({ ...cache, ...patch });
}

export function clearAdminProfile() {
  emit(null);
}

export function useAdminProfile() {
  const [profile, setProfile] = useState(cache);
  useEffect(() => {
    listeners.add(setProfile);
    if (cache) setProfile(cache);
    else loadAdminProfile();
    return () => listeners.delete(setProfile);
  }, []);
  return profile;
}