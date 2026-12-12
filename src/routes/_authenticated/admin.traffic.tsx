import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const Route = createFileRoute("/_authenticated/admin/traffic")({
  head: () => ({ meta: [
    { title: "流量點閱查詢｜管理後台" },
    { name: "description", content: "查詢網站各頁面點閱次數與造訪人次" },
    { property: "og:title", content: "流量點閱查詢" },
    { property: "og:description", content: "查詢網站各頁面點閱次數與造訪人次" },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: TrafficPage,
});

type Row = { path: string; session_id: string | null; device: string | null; created_at: string };
const tpeDate = (iso: string) => new Date(new Date(iso).getTime() + 8 * 3600e3).toISOString().slice(0, 10);

function TrafficPage() {
  const today = tpeDate(new Date().toISOString());
  const [from, setFrom] = useState(tpeDate(new Date(Date.now() - 6 * 86400e3).toISOString()));
  const [to, setTo] = useState(today);
  const [kw, setKw] = useState("");

  const { data = [], isLoading, error } = useQuery({
    queryKey: ["page_views", from, to],
    queryFn: async () => {
      const all: Row[] = [];
      for (let i = 0; i < 20; i++) {
        const { data, error } = await (supabase as any).from("page_views")
          .select("path, session_id, device, created_at")
          .gte("created_at", `${from}T00:00:00+08:00`).lte("created_at", `${to}T23:59:59.999+08:00`)
          .order("created_at", { ascending: false }).range(i * 1000, i * 1000 + 999);
        if (error) throw error;
        all.push(...(data as Row[]));
        if (data.length < 1000) break;
      }
      return all;
    },
  });

  const rows = useMemo(() => data.filter((r) => !kw || r.path.includes(kw)), [data, kw]);
  const stats = useMemo(() => {
    const byPath = new Map<string, { views: number; s: Set<string> }>();
    const byDay = new Map<string, { views: number; s: Set<string> }>();
    const sessions = new Set<string>(); let mobile = 0;
    for (const r of rows) {
      const sid = r.session_id ?? r.created_at;
      sessions.add(sid); if (r.device === "mobile") mobile++;
      const p = byPath.get(r.path) ?? { views: 0, s: new Set() }; p.views++; p.s.add(sid); byPath.set(r.path, p);
      const d = tpeDate(r.created_at); const x = byDay.get(d) ?? { views: 0, s: new Set() }; x.views++; x.s.add(sid); byDay.set(d, x);
    }
    return {
      views: rows.length, visits: sessions.size, mobile,
      paths: [...byPath].map(([k, v]) => ({ k, views: v.views, visits: v.s.size })).sort((a, b) => b.views - a.views).slice(0, 50),
      days: [...byDay].map(([k, v]) => ({ k, views: v.views, visits: v.s.size })).sort((a, b) => b.k.localeCompare(a.k)),
    };
  }, [rows]);

  return (
    <div className="space-y-4 p-4 md:p-6">
      <h1 className="text-2xl font-bold">流量點閱查詢</h1>
      <Card><CardContent className="grid gap-3 pt-6 sm:grid-cols-3">
        <div><Label>開始日期</Label><Input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} /></div>
        <div><Label>結束日期</Label><Input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} /></div>
        <div><Label>頁面關鍵字</Label><Input placeholder="例如 /shop" value={kw} onChange={(e) => setKw(e.target.value)} /></div>
      </CardContent></Card>
      {error && <p className="text-destructive">讀取失敗：{(error as Error).message}</p>}
      {isLoading ? <p className="text-muted-foreground">載入中…</p> : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <Card><CardHeader><CardTitle className="text-sm text-muted-foreground">點閱次數</CardTitle></CardHeader><CardContent className="text-3xl font-bold">{stats.views.toLocaleString()}</CardContent></Card>
            <Card><CardHeader><CardTitle className="text-sm text-muted-foreground">造訪次數</CardTitle></CardHeader><CardContent className="text-3xl font-bold">{stats.visits.toLocaleString()}</CardContent></Card>
            <Card><CardHeader><CardTitle className="text-sm text-muted-foreground">手機點閱占比</CardTitle></CardHeader><CardContent className="text-3xl font-bold">{stats.views ? Math.round(stats.mobile / stats.views * 100) : 0}%</CardContent></Card>
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card><CardHeader><CardTitle>熱門頁面</CardTitle></CardHeader><CardContent>
              <Table><TableHeader><TableRow><TableHead>頁面</TableHead><TableHead className="text-right">點閱</TableHead><TableHead className="text-right">造訪</TableHead></TableRow></TableHeader>
                <TableBody>{stats.paths.map((p) => <TableRow key={p.k}><TableCell className="break-all">{p.k}</TableCell><TableCell className="text-right">{p.views}</TableCell><TableCell className="text-right">{p.visits}</TableCell></TableRow>)}
                {!stats.paths.length && <TableRow><TableCell colSpan={3} className="text-center text-muted-foreground">此期間尚無資料</TableCell></TableRow>}</TableBody></Table>
            </CardContent></Card>
            <Card><CardHeader><CardTitle>每日流量</CardTitle></CardHeader><CardContent>
              <Table><TableHeader><TableRow><TableHead>日期</TableHead><TableHead className="text-right">點閱</TableHead><TableHead className="text-right">造訪</TableHead></TableRow></TableHeader>
                <TableBody>{stats.days.map((d) => <TableRow key={d.k}><TableCell>{d.k}</TableCell><TableCell className="text-right">{d.views}</TableCell><TableCell className="text-right">{d.visits}</TableCell></TableRow>)}</TableBody></Table>
            </CardContent></Card>
          </div>
        </>
      )}
    </div>
  );
}
