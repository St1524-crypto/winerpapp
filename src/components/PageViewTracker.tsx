import { useEffect, useRef } from "react";
import { useRouterState } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";

function sessionId() {
  try {
    let id = sessionStorage.getItem("pv_sid");
    if (!id) { id = crypto.randomUUID(); sessionStorage.setItem("pv_sid", id); }
    return id;
  } catch { return null; }
}

export function PageViewTracker() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const last = useRef<string | null>(null);
  useEffect(() => {
    if (!path || last.current === path) return;
    last.current = path;
    (async () => {
      const { data } = await supabase.auth.getSession();
      const ref = document.referrer && !document.referrer.startsWith(location.origin) ? document.referrer.slice(0, 300) : null;
      await (supabase as any).from("page_views").insert({
        path: path.slice(0, 500),
        session_id: sessionId(),
        user_id: data.session?.user.id ?? null,
        device: window.matchMedia("(max-width: 768px)").matches ? "mobile" : "desktop",
        referrer: ref,
      });
    })().catch(() => {});
  }, [path]);
  return null;
}
