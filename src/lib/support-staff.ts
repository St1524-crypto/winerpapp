/** 客服後台：只有超級管理員與管理員可以查看並回覆會員對話。 */
export const SUPPORT_STAFF_ROLES = ["super_admin", "admin"] as const;

export function canReplySupport(roles: readonly string[]) {
  return roles.some((r) => (SUPPORT_STAFF_ROLES as readonly string[]).includes(r));
}

/** 會員在客服上次查看之後又有新訊息，就算「未讀」。 */
export function isThreadUnread(updatedAt: string, staffReadAt: string | null) {
  if (!staffReadAt) return true;
  return new Date(updatedAt).getTime() > new Date(staffReadAt).getTime();
}

/** 客服人員的回覆交給 AI 當上下文時，視為助理發言並標明來源。 */
export function toAiHistoryMessage(m: { role: string; content: string }) {
  return m.role === "agent"
    ? { role: "assistant", content: `（客服人員回覆）${m.content}` }
    : { role: m.role, content: m.content };
}
