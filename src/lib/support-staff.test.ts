import { describe, expect, it } from "vitest";
import { canReplySupport, isThreadUnread, toAiHistoryMessage } from "./support-staff";

describe("support staff replies", () => {
  it("lets only super admins and admins reply to members", () => {
    expect(canReplySupport(["super_admin"])).toBe(true);
    expect(canReplySupport(["member", "admin"])).toBe(true);
    expect(canReplySupport(["sales"])).toBe(false);
    expect(canReplySupport(["finance", "warehouse", "member"])).toBe(false);
    expect(canReplySupport([])).toBe(false);
  });
  it("marks a conversation unread until staff has seen the member's latest message", () => {
    expect(isThreadUnread("2026-12-18T01:00:00Z", null)).toBe(true);
    expect(isThreadUnread(null, null)).toBe(false);
    expect(isThreadUnread(null, "2026-12-18T01:00:00Z")).toBe(false);
    expect(isThreadUnread("2026-12-18T01:00:00Z", "2026-12-18T00:59:00Z")).toBe(true);
    expect(isThreadUnread("2026-12-18T01:00:00Z", "2026-12-18T01:00:00Z")).toBe(false);
    expect(isThreadUnread("2026-12-18T01:00:00Z", "2026-12-18T02:00:00Z")).toBe(false);
  });
  it("passes staff replies to the AI as labelled assistant turns", () => {
    expect(toAiHistoryMessage({ role: "agent", content: "已為您安排出貨" })).toEqual({
      role: "assistant",
      content: "（客服人員回覆）已為您安排出貨",
    });
    expect(toAiHistoryMessage({ role: "user", content: "hi" })).toEqual({ role: "user", content: "hi" });
  });
});
