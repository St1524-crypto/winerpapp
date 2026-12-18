import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { requireMemberCompany } from "./member-company.server";
import { memberBelongsToCompany } from "./member-company";
import { isThreadUnread } from "./support-staff";

type Db = SupabaseClient<Database>;
const PAGE = 200;
const MAX_THREADS = 100;

export type StaffThread = {
  id: string;
  title: string;
  preview: string;
  updatedAt: string;
  unread: boolean;
  memberName: string;
  memberNo: string | null;
  phone: string | null;
};

/** 目前公司會員的客服對話（最新在前）。呼叫者必須是管理員。 */
export async function listStaffThreads(db: Db): Promise<StaffThread[]> {
  const companyId = await requireMemberCompany(db);
  const out: StaffThread[] = [];
  for (let page = 0; page < 10 && out.length < MAX_THREADS; page++) {
    const { data: threads, error } = await supabaseAdmin
      .from("support_threads")
      .select("id, user_id, title, staff_read_at, last_message_preview, last_message_at, last_member_message_at")
      // 還沒有任何訊息的空對話不列入，避免清單出現一堆「新對話」
      .not("last_message_at", "is", null)
      .order("last_message_at", { ascending: false })
      .order("id", { ascending: true })
      .range(page * PAGE, page * PAGE + PAGE - 1);
    if (error) throw new Error("無法讀取客服對話");
    const rows = threads ?? [];
    if (rows.length === 0) break;
    const userIds = [...new Set(rows.map((t) => t.user_id))];
    const [profiles, memberships] = await Promise.all([
      supabaseAdmin
        .from("profiles")
        .select("id, name, display_name, member_no, phone, current_company_id")
        .in("id", userIds),
      supabaseAdmin.from("company_members").select("user_id, company_id").in("user_id", userIds),
    ]);
    if (profiles.error || memberships.error) throw new Error("無法確認會員公司");
    const byUser = new Map((profiles.data ?? []).map((p) => [p.id, p]));
    const companies = new Map<string, string[]>();
    for (const m of memberships.data ?? []) {
      companies.set(m.user_id, [...(companies.get(m.user_id) ?? []), m.company_id]);
    }
    for (const t of rows) {
      if (!t.last_message_at) continue;
      const p = byUser.get(t.user_id);
      if (!memberBelongsToCompany(companyId, p?.current_company_id ?? null, companies.get(t.user_id) ?? [])) continue;
      out.push({
        id: t.id,
        title: t.title,
        preview: t.last_message_preview ?? "",
        updatedAt: t.last_message_at,
        unread: isThreadUnread(t.last_member_message_at, t.staff_read_at),
        memberName: p?.name || p?.display_name || "（未填姓名）",
        memberNo: p?.member_no ?? null,
        phone: p?.phone ?? null,
      });
      if (out.length >= MAX_THREADS) break;
    }
    if (rows.length < PAGE) break;
  }
  return out;
}

/** 確認呼叫者是管理員、且這個對話的會員屬於目前公司。 */
async function requireStaffThread(db: Db, threadId: string) {
  const { data: thread, error } = await supabaseAdmin
    .from("support_threads")
    .select("id, user_id")
    .eq("id", threadId)
    .maybeSingle();
  if (error) throw new Error("無法讀取客服對話");
  // 先驗證身分，再回報找不到，避免未授權者探測對話是否存在
  await requireMemberCompany(db, thread?.user_id);
  if (!thread) throw new Error("找不到這個對話");
  return thread;
}

export async function listStaffMessages(db: Db, threadId: string) {
  await requireStaffThread(db, threadId);
  const { data, error } = await supabaseAdmin
    .from("support_messages")
    .select("id, role, content, created_at")
    .eq("thread_id", threadId)
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) throw new Error("無法讀取訊息");
  return (data ?? []).reverse();
}

export async function markStaffThreadRead(db: Db, threadId: string) {
  await requireStaffThread(db, threadId);
  const { error } = await supabaseAdmin
    .from("support_threads")
    .update({ staff_read_at: new Date().toISOString() })
    .eq("id", threadId);
  if (error) throw new Error("無法更新已讀狀態");
}

export async function replyAsStaff(db: Db, staffId: string, threadId: string, message: string) {
  const thread = await requireStaffThread(db, threadId);
  const { error } = await supabaseAdmin.from("support_messages").insert({
    thread_id: threadId,
    user_id: thread.user_id,
    sender_id: staffId,
    role: "agent",
    content: message,
  });
  if (error) throw new Error("回覆失敗，請再試一次");
  const now = new Date().toISOString();
  await supabaseAdmin
    .from("support_threads")
    .update({ staff_read_at: now })
    .eq("id", threadId);
}
