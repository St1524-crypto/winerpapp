import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Bot, Headset, Loader2, MessagesSquare, Send } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/hooks/use-auth";
import { useCurrentCompany } from "@/hooks/use-current-company";
import { canReplySupport } from "@/lib/support-staff";
import {
  staffListMessages,
  staffListThreads,
  staffMarkThreadRead,
  staffReplyThread,
} from "@/lib/support.functions";

export const Route = createFileRoute("/_authenticated/admin/support")({
  head: () => ({
    meta: [
      { title: "客服對話｜管理後台" },
      { name: "description", content: "查看會員的客服對話並由管理員親自回覆" },
      { property: "og:title", content: "客服對話" },
      { property: "og:description", content: "查看會員的客服對話並由管理員親自回覆" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SupportInboxPage,
});

const fmt = (iso: string) =>
  new Date(iso).toLocaleString("zh-TW", {
    timeZone: "Asia/Taipei",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

function SupportInboxPage() {
  const { roles, rolesLoaded } = useAuth();
  const { currentCompanyId } = useCurrentCompany();
  const allowed = canReplySupport(roles);
  const qc = useQueryClient();
  const listFn = useServerFn(staffListThreads);
  const messagesFn = useServerFn(staffListMessages);
  const readFn = useServerFn(staffMarkThreadRead);
  const replyFn = useServerFn(staffReplyThread);

  const [activeId, setActiveId] = useState<string | null>(null);
  const [keyword, setKeyword] = useState("");
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [reply, setReply] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

  // 切換公司時關閉目前對話，避免顯示或回覆到別家公司的會員
  useEffect(() => {
    setActiveId(null);
    setReply("");
  }, [currentCompanyId]);

  const threadsKey = ["support-staff", "threads", currentCompanyId];
  const threads = useQuery({
    queryKey: threadsKey,
    queryFn: () => listFn(),
    enabled: allowed && !!currentCompanyId,
    refetchInterval: 30000,
  });
  const messages = useQuery({
    queryKey: ["support-staff", "messages", currentCompanyId, activeId],
    queryFn: () => messagesFn({ data: { threadId: activeId! } }),
    enabled: allowed && !!activeId,
    refetchInterval: 15000,
  });

  const markRead = useMutation({
    mutationFn: (threadId: string) => readFn({ data: { threadId } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: threadsKey }),
  });
  const send = useMutation({
    mutationFn: (v: { threadId: string; message: string }) => replyFn({ data: v }),
    onSuccess: () => {
      setReply("");
      toast.success("已回覆會員");
      qc.invalidateQueries({ queryKey: ["support-staff"] });
    },
    onError: (e: unknown) => toast.error(e instanceof Error ? e.message : "回覆失敗"),
  });

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages.data]);

  const list = useMemo(() => {
    const kw = keyword.trim().toLowerCase();
    return (threads.data ?? []).filter((t) => {
      if (onlyUnread && !t.unread) return false;
      if (!kw) return true;
      return [t.memberName, t.memberNo ?? "", t.phone ?? "", t.title, t.preview].some((v) =>
        v.toLowerCase().includes(kw),
      );
    });
  }, [threads.data, keyword, onlyUnread]);
  const unreadCount = (threads.data ?? []).filter((t) => t.unread).length;
  const active = (threads.data ?? []).find((t) => t.id === activeId) ?? null;

  const open = (id: string) => {
    setActiveId(id);
    setReply("");
    markRead.mutate(id);
  };
  const submit = () => {
    const message = reply.trim();
    if (!message || !activeId || send.isPending) return;
    send.mutate({ threadId: activeId, message });
  };

  if (rolesLoaded && !allowed) {
    return <div className="p-6 text-sm text-muted-foreground">只有超級管理員與管理員可以使用客服對話。</div>;
  }

  return (
    <div className="space-y-4 p-4 md:p-6">
      <div className="flex flex-wrap items-center gap-2">
        <MessagesSquare className="h-5 w-5" />
        <h1 className="text-2xl font-bold">客服對話</h1>
        {unreadCount > 0 && <Badge variant="destructive">{unreadCount} 個新訊息</Badge>}
      </div>

      <Card className="grid min-h-[70vh] grid-cols-1 overflow-hidden md:grid-cols-[320px_minmax(0,1fr)]">
        {/* 對話清單 */}
        <div className={`min-h-0 flex-col border-b md:flex md:border-b-0 md:border-r ${activeId ? "hidden" : "flex"}`}>
          <div className="space-y-2 border-b p-3">
            <Input
              placeholder="搜尋姓名、會員編號、電話"
              aria-label="搜尋對話"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
            />
            <div className="flex gap-2">
              <Button size="sm" variant={onlyUnread ? "outline" : "default"} onClick={() => setOnlyUnread(false)}>
                全部
              </Button>
              <Button size="sm" variant={onlyUnread ? "default" : "outline"} onClick={() => setOnlyUnread(true)}>
                只看新訊息
              </Button>
            </div>
          </div>
          <div className="max-h-[70vh] flex-1 overflow-y-auto">
            {threads.isLoading && <div className="p-4 text-sm text-muted-foreground">載入中…</div>}
            {threads.error && (
              <div className="p-4 text-sm text-destructive">
                {threads.error instanceof Error ? threads.error.message : "無法讀取客服對話"}
              </div>
            )}
            {!threads.isLoading && !threads.error && list.length === 0 && (
              <div className="p-4 text-sm text-muted-foreground">目前沒有符合的對話</div>
            )}
            {list.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => open(t.id)}
                className={`block w-full border-b px-3 py-2.5 text-left transition-colors hover:bg-accent/50 ${
                  activeId === t.id ? "bg-accent" : ""
                }`}
              >
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
                  <span className="truncate text-sm font-medium">
                    {t.memberName}
                    {t.memberNo && <span className="ml-1 text-xs font-normal text-muted-foreground">{t.memberNo}</span>}
                  </span>
                  <span className="shrink-0 text-[11px] text-muted-foreground">{fmt(t.updatedAt)}</span>
                </div>
                <div className="mt-1 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
                  <span className="truncate text-xs text-muted-foreground">{t.preview || t.title}</span>
                  {t.unread && (
                    <Badge variant="destructive" className="shrink-0 px-1.5 py-0 text-[10px]">
                      新訊息
                    </Badge>
                  )}
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* 對話內容 */}
        <div className={`min-h-0 min-w-0 flex-col md:flex ${activeId ? "flex" : "hidden"}`}>
          {!active ? (
            <div className="flex flex-1 items-center justify-center p-6 text-sm text-muted-foreground">
              請從左側選擇一個對話
            </div>
          ) : (
            <>
              <div className="flex items-center gap-2 border-b p-3">
                <Button
                  size="icon"
                  variant="ghost"
                  className="md:hidden"
                  aria-label="返回對話清單"
                  onClick={() => setActiveId(null)}
                >
                  <ArrowLeft className="h-4 w-4" />
                </Button>
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold">{active.memberName}</div>
                  <div className="truncate text-xs text-muted-foreground">
                    {[active.memberNo, active.phone].filter(Boolean).join("・") || "—"}
                  </div>
                </div>
              </div>
              <div ref={scrollRef} className="max-h-[55vh] flex-1 space-y-3 overflow-y-auto p-4">
                {messages.isLoading && <div className="text-sm text-muted-foreground">載入中…</div>}
                {messages.error && (
                  <div className="text-sm text-destructive">
                    {messages.error instanceof Error ? messages.error.message : "無法讀取訊息"}
                  </div>
                )}
                {(messages.data ?? []).map((m) => (
                  <div key={m.id} className={`flex ${m.role === "user" ? "justify-start" : "justify-end"}`}>
                    <div
                      className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm whitespace-pre-wrap ${
                        m.role === "user"
                          ? "rounded-bl-sm bg-muted"
                          : m.role === "agent"
                            ? "rounded-br-sm bg-primary text-primary-foreground"
                            : "rounded-br-sm border bg-background"
                      }`}
                    >
                      <div className="mb-1 flex items-center gap-1 text-[11px] opacity-80">
                        {m.role === "agent" && <Headset className="h-3 w-3" />}
                        {m.role === "assistant" && <Bot className="h-3 w-3" />}
                        {m.role === "user" ? "會員" : m.role === "agent" ? "客服人員" : "AI 小幫手"}
                        <span>・{fmt(m.created_at)}</span>
                      </div>
                      {m.content}
                    </div>
                  </div>
                ))}
              </div>
              <div className="space-y-2 border-t p-3">
                <Textarea
                  rows={3}
                  maxLength={2000}
                  placeholder="輸入要回覆會員的內容…"
                  aria-label="回覆內容"
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  disabled={send.isPending}
                />
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-muted-foreground">會員會在「源晶小幫手」視窗看到這則回覆</span>
                  <Button onClick={submit} disabled={!reply.trim() || send.isPending}>
                    {send.isPending ? (
                      <Loader2 className="mr-1 h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="mr-1 h-4 w-4" />
                    )}
                    送出回覆
                  </Button>
                </div>
              </div>
            </>
          )}
        </div>
      </Card>
    </div>
  );
}
