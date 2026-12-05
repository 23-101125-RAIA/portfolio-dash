import { useEffect, useState } from "react";
import { supabase } from "../../supabaseClient";

const EVENT = "contact-messages-changed";

export function emitMessagesChanged() {
  window.dispatchEvent(new Event(EVENT));
}

function isUnread(status) {
  const s = String(status || "new").toLowerCase().trim();
  return s === "new" || s === "unread";
}

export function useUnreadCount() {
  const [count, setCount] = useState(null);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      const { data, error } = await supabase.from("contact_messages").select("status");
      if (!alive) return;
      setCount(error || !data ? null : data.filter((row) => isUnread(row.status)).length);
    };
    load();
    const channel = supabase
      .channel(`unread-count-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "contact_messages" }, load)
      .subscribe();
    window.addEventListener(EVENT, load);
    window.addEventListener("focus", load);
    return () => {
      alive = false;
      window.removeEventListener(EVENT, load);
      window.removeEventListener("focus", load);
      supabase.removeChannel(channel);
    };
  }, []);

  return count;
}