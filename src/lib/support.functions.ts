import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { PRICE_RULE } from "@/lib/support-products";
import { buildSupportProductSection } from "@/lib/support-products.server";
import { toAiHistoryMessage } from "@/lib/support-staff";
import {
  listStaffMessages,
  listStaffThreads,
  markStaffThreadRead,
  replyAsStaff,
} from "@/lib/support-staff.server";

const SYSTEM_PROMPT = `你是「源晶小幫手」，源晶商城的 AI 客服助理。
- 用親切、簡潔、繁體中文回答客戶。
- 你可以協助：商品推薦與詢問、訂單流程、配送、付款、會員與經銷商資訊。
- 若客戶詢問特定商品，根據提供的「商品資料庫」內容回覆價格、庫存、描述。
${PRICE_RULE}
- 不確定的事情請誠實說「我幫您轉接專人客服」，不要編造。
- 回覆控制在 3 段以內，重點優先。`;

/** 會員視窗只能讀寫自己的對話；管理員雖然看得到別人的對話，也不能從會員視窗寫入。 */
async function requireOwnThread(
  db: { from: (table: "support_threads") => any },
  userId: string,
  threadId: string,
) {
  const { data, error } = await db
    .from("support_threads")
    .select("id")
    .eq("id", threadId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error || !data) throw new Error("找不到這個對話");
}

export const listThreads = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase } = context;
    const { data, error } = await supabase
      .from("support_threads")
      .select("id, title, created_at, updated_at")
      // 管理員的權限看得到所有人的對話，會員視窗只列自己的
      .eq("user_id", context.userId)
      .order("updated_at", { ascending: false });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const createThread = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data, error } = await supabase
      .from("support_threads")
      .insert({ user_id: userId, title: "新對話" })
      .select("id, title, created_at, updated_at")
      .single();
    if (error) throw new Error(error.message);
    return data;
  });

export const deleteThread = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ threadId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { error } = await supabase.from("support_threads").delete().eq("id", data.threadId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const listMessages = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ threadId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    await requireOwnThread(supabase, context.userId, data.threadId);
    const { data: rows, error } = await supabase
      .from("support_messages")
      .select("id, role, content, created_at")
      .eq("thread_id", data.threadId)
      .order("created_at", { ascending: true });
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export const getActiveAnnouncement = createServerFn({ method: "GET" }).handler(async () => {
  const { data } = await supabaseAdmin
    .from("support_announcements")
    .select("id, title, content, created_at")
    .eq("is_active", true)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data;
});

export const checkIn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const today = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Taipei" }))
      .toISOString()
      .slice(0, 10);
    const { data: existing } = await supabase
      .from("support_checkins")
      .select("id")
      .eq("user_id", userId)
      .eq("checkin_date", today)
      .maybeSingle();
    if (existing) {
      const { count } = await supabase
        .from("support_checkins")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId);
      return { alreadyCheckedIn: true, totalDays: count ?? 0, date: today };
    }
    const { error } = await supabase
      .from("support_checkins")
      .insert({ user_id: userId, checkin_date: today });
    if (error) throw new Error(error.message);
    const { count } = await supabase
      .from("support_checkins")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId);
    return { alreadyCheckedIn: false, totalDays: count ?? 0, date: today };
  });

export const getCheckInStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const today = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Taipei" }))
      .toISOString()
      .slice(0, 10);
    const [{ data: today_row }, { count }] = await Promise.all([
      supabase
        .from("support_checkins")
        .select("id")
        .eq("user_id", userId)
        .eq("checkin_date", today)
        .maybeSingle(),
      supabase.from("support_checkins").select("id", { count: "exact", head: true }).eq("user_id", userId),
    ]);
    return { checkedInToday: !!today_row, totalDays: count ?? 0, date: today };
  });

export const sendChatMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        threadId: z.string().uuid(),
        message: z.string().min(1).max(2000),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const apiKey = process.env.LOVABLE_API_KEY;
    if (!apiKey) throw new Error("Missing LOVABLE_API_KEY");

    // 只能在自己的對話裡發言（管理員回覆會員請走客服後台）
    await requireOwnThread(supabase, userId, data.threadId);

    // Save user message
    const { error: userErr } = await supabase.from("support_messages").insert({
      thread_id: data.threadId,
      user_id: userId,
      role: "user",
      content: data.message,
    });
    if (userErr) throw new Error(userErr.message);

    // Load recent history
    const { data: history } = await supabase
      .from("support_messages")
      .select("role, content")
      .eq("thread_id", data.threadId)
      .order("created_at", { ascending: false })
      .limit(20);
    // 取最新 20 則再排回時間順序，長對話才不會只看到最舊的訊息
    history?.reverse();

    // 每次提問都重新讀取最新售價與庫存；追問時參考前幾則會員訊息找商品
    const earlier = (history ?? []).filter((m) => m.role === "user").map((m) => m.content).slice(-4, -1);
    const productSection = await buildSupportProductSection(data.message, earlier);

    // Touch thread updated_at + auto-title if needed
    const { data: thread } = await supabase
      .from("support_threads")
      .select("title")
      .eq("id", data.threadId)
      .maybeSingle();
    const newTitle =
      thread?.title === "新對話" || !thread?.title
        ? data.message.slice(0, 24)
        : thread.title;
    await supabase
      .from("support_threads")
      .update({
        title: newTitle,
        updated_at: new Date().toISOString(),
      })
      .eq("id", data.threadId);

    // Call Lovable AI Gateway
    const messages = [
      { role: "system", content: `${SYSTEM_PROMPT}\n\n${productSection}` },
      ...(history ?? []).map(toAiHistoryMessage),
    ];

    const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        messages,
      }),
    });

    if (res.status === 429) throw new Error("AI 客服暫時忙線中，請稍後再試。");
    if (res.status === 402) throw new Error("AI 額度不足，請聯絡管理員。");
    if (!res.ok) {
      const t = await res.text().catch(() => "");
      throw new Error(`AI 回應失敗：${res.status} ${t}`);
    }
    const json = (await res.json()) as any;
    const reply: string = json?.choices?.[0]?.message?.content ?? "（無回應）";

    const { error: aiErr } = await supabase.from("support_messages").insert({
      thread_id: data.threadId,
      user_id: userId,
      role: "assistant",
      content: reply,
    });
    if (aiErr) throw new Error(aiErr.message);

    return { reply };
  });

// Admin: announcements CRUD
export const listAnnouncements = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase } = context;
    const { data, error } = await supabase
      .from("support_announcements")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const upsertAnnouncement = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        id: z.string().uuid().optional(),
        title: z.string().min(1).max(200),
        content: z.string().min(1).max(2000),
        is_active: z.boolean().default(true),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    if (data.id) {
      const { error } = await supabase
        .from("support_announcements")
        .update({ title: data.title, content: data.content, is_active: data.is_active })
        .eq("id", data.id);
      if (error) throw new Error(error.message);
    } else {
      const { error } = await supabase.from("support_announcements").insert({
        title: data.title,
        content: data.content,
        is_active: data.is_active,
        created_by: userId,
      });
      if (error) throw new Error(error.message);
    }
    return { ok: true };
  });

export const deleteAnnouncement = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { error } = await supabase.from("support_announcements").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// Staff (super_admin / admin): view and reply to member conversations.
// Role and company scope are enforced inside the *.server helpers.
const threadInput = (d: unknown) => z.object({ threadId: z.string().uuid() }).parse(d);

export const staffListThreads = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => listStaffThreads(context.supabase));

export const staffListMessages = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(threadInput)
  .handler(async ({ data, context }) => listStaffMessages(context.supabase, data.threadId));

export const staffMarkThreadRead = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(threadInput)
  .handler(async ({ data, context }) => {
    await markStaffThreadRead(context.supabase, data.threadId);
    return { ok: true };
  });

export const staffReplyThread = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({ threadId: z.string().uuid(), message: z.string().trim().min(1).max(2000) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await replyAsStaff(context.supabase, context.userId, data.threadId, data.message);
    return { ok: true };
  });
