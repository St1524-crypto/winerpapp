import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, CalendarDays, Download, Loader2, RefreshCw, RotateCcw, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { ForbiddenScreen } from "@/components/ForbiddenScreen";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useAuth, type AppRole } from "@/hooks/use-auth";
import { MonthlyBonusDiffPreviewCard } from "@/components/admin/MonthlyBonusDiffPreviewCard";
import { adminListBonusRecalculationRuns, adminRunBonusRecalculation } from "@/lib/bonus.functions";

const VIEW_ROLES: AppRole[] = ["super_admin", "admin", "finance"];
const APPLY_ROLES: AppRole[] = ["super_admin", "admin"];

type Scope = "daily" | "monthly";
type Mode = "preview" | "clawback" | "correction";

const MODE_LABEL: Record<Mode, string> = {
  preview: "預覽重算",
  clawback: "追回已發放",
  correction: "更正重算",
};

const MODE_DESC: Record<Mode, string> = {
  preview: "只計算差異並寫入稽核紀錄，不修改獎金、錢包或點數。",
  clawback: "針對已發放紀錄建立負向 clawback bonus_records，不直接異動 wallet 或 point_transactions。",
  correction: "重新計算尚未發放的獎金；若已有 released 紀錄，系統會阻擋並要求先走追回流程。",
};

export const Route = createFileRoute("/_authenticated/admin/bonuses/recalculation")({
  validateSearch: (search: Record<string, unknown>): { ym?: string } => {
    const ym = String(search["ym"] ?? "");
    return /^\d{6}$/.test(ym) ? { ym } : {};
  },
  component: Guard,
});

function Guard() {
  const { roles, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!roles.some((role) => VIEW_ROLES.includes(role))) {
    return <ForbiddenScreen requiredRoles={VIEW_ROLES} pageName="獎金重算管理" />;
  }

  return <BonusRecalculationPage />;
}

function todayTw() {
  const now = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Taipei" }));
  return now.toISOString().slice(0, 10);
}

function currentYmTw() {
  const now = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Taipei" }));
  return `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}`;
}

function n(value: unknown) {
  return Number(value ?? 0).toLocaleString("zh-TW");
}

function statusTone(status: string) {
  if (status === "completed") return "default";
  if (status === "blocked") return "secondary";
  if (status === "failed") return "destructive";
  return "outline";
}

function BonusRecalculationPage() {
  const { ym: searchYm } = Route.useSearch();
  const { roles } = useAuth();
  const canApply = roles.some((role) => APPLY_ROLES.includes(role));
  const [scope, setScope] = useState<Scope>("daily");
  const [mode, setMode] = useState<Mode>("preview");
  const [dailyDate, setDailyDate] = useState(todayTw());
  const [monthlyYm, setMonthlyYm] = useState(currentYmTw());
  const [busy, setBusy] = useState(false);
  const [runsLoading, setRunsLoading] = useState(false);
  const [lastResult, setLastResult] = useState<any | null>(null);
  const [runs, setRuns] = useState<any[]>([]);
  const [confirmApply, setConfirmApply] = useState(false);

  const target = scope === "daily" ? dailyDate : monthlyYm;
  const summary = lastResult?.after ?? lastResult?.before ?? {};
  const settlementRpc = lastResult?.settlement_rpc ?? {};
  const runRows = useMemo(() => runs.slice(0, 20), [runs]);

  async function loadRuns() {
    setRunsLoading(true);
    try {
      const res = await adminListBonusRecalculationRuns({ data: { limit: 30 } });
      setRuns(res.runs ?? []);
    } catch (error: any) {
      toast.error(error?.message ?? "讀取重算紀錄失敗");
    } finally {
      setRunsLoading(false);
    }
  }

  useEffect(() => {
    loadRuns();
  }, []);

  async function execute(dryRun: boolean) {
    if (!dryRun && !canApply) {
      toast.error("只有 super_admin / admin 可以正式執行重算");
      return;
    }

    setBusy(true);
    try {
      const result = await adminRunBonusRecalculation({
        data: { scope, target, dryRun, mode },
      });
      setLastResult(result);
      await loadRuns();

      if (result?.blocked || result?.apply_allowed === false) {
        toast.warning(result.reason ?? result.apply_block_reason ?? "重算已被安全規則阻擋");
      } else {
        toast.success(dryRun ? "Dry-run 預覽完成" : "正式重算完成");
      }
    } catch (error: any) {
      toast.error(error?.message ?? "獎金重算失敗");
    } finally {
      setBusy(false);
      setConfirmApply(false);
    }
  }

  function downloadJson() {
    if (!lastResult) return;
    const blob = new Blob([JSON.stringify(lastResult, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `bonus_recalculation_${lastResult.mode ?? mode}_${target}_${lastResult.run_id ?? "report"}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
            <RotateCcw className="h-6 w-6 text-primary" />
            獎金重算管理
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            每日或每月獎金先 Dry-run 預覽，再由 super_admin / admin 二次確認正式執行。
          </p>
        </div>
        <Button asChild variant="outline">
          <Link to="/admin/bonuses">
            <ArrowLeft className="mr-2 h-4 w-4" />
            回獎金營運中心
          </Link>
        </Button>
      </div>

      <MonthlyBonusDiffPreviewCard initialYm={searchYm} />

      <Card>
        <CardHeader>
          <CardTitle>重算條件</CardTitle>
          <CardDescription>
            Dry-run 只產生稽核結果；正式執行仍不直接寫 wallet、reward_wallet_logs 或 point_transactions。
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid gap-4 md:grid-cols-3">
            <div className="space-y-2">
              <Label>重算範圍</Label>
              <div className="flex rounded-md border p-1">
                <Button
                  type="button"
                  variant={scope === "daily" ? "default" : "ghost"}
                  className="flex-1"
                  onClick={() => setScope("daily")}
                >
                  日獎金
                </Button>
                <Button
                  type="button"
                  variant={scope === "monthly" ? "default" : "ghost"}
                  className="flex-1"
                  onClick={() => setScope("monthly")}
                >
                  月獎金
                </Button>
              </div>
            </div>

            {scope === "daily" ? (
              <div className="space-y-2">
                <Label htmlFor="daily-date">結算日期</Label>
                <Input id="daily-date" type="date" value={dailyDate} onChange={(e) => setDailyDate(e.target.value)} />
              </div>
            ) : (
              <div className="space-y-2">
                <Label htmlFor="monthly-ym">結算月份 YYYYMM</Label>
                <Input
                  id="monthly-ym"
                  inputMode="numeric"
                  maxLength={6}
                  value={monthlyYm}
                  onChange={(e) => setMonthlyYm(e.target.value.replace(/\D/g, "").slice(0, 6))}
                />
              </div>
            )}

            <div className="space-y-2">
              <Label>安全限制</Label>
              <div className="space-y-1 rounded-md border bg-muted/30 px-3 py-2 text-sm">
                <div>Dry-run：super_admin / admin / finance</div>
                <div>正式執行：super_admin / admin</div>
                <div>發放錢包：不在此頁執行</div>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <Label>執行模式</Label>
            <div className="grid gap-2 md:grid-cols-3">
              {(Object.keys(MODE_LABEL) as Mode[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
                  className={`rounded-md border p-3 text-left text-sm transition ${
                    mode === m ? "border-primary bg-primary/10" : "hover:bg-muted/40"
                  }`}
                >
                  <div className="font-semibold">{MODE_LABEL[m]}</div>
                  <div className="mt-1 text-xs text-muted-foreground">{MODE_DESC[m]}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button onClick={() => execute(true)} disabled={busy}>
              {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CalendarDays className="mr-2 h-4 w-4" />}
              Dry-run 預覽（{MODE_LABEL[mode]}）
            </Button>
            <Button
              variant={mode === "clawback" ? "destructive" : "default"}
              onClick={() => setConfirmApply(true)}
              disabled={busy || !canApply}
            >
              <ShieldAlert className="mr-2 h-4 w-4" />
              正式執行（{MODE_LABEL[mode]}）
            </Button>
            <Button variant="outline" onClick={loadRuns} disabled={runsLoading}>
              {runsLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
              重新整理紀錄
            </Button>
            {lastResult && (
              <Button variant="ghost" onClick={downloadJson}>
                <Download className="mr-2 h-4 w-4" />
                下載 JSON
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {lastResult && (
        <Card>
          <CardHeader>
            <CardTitle>重算結果</CardTitle>
            <CardDescription>
              模式：<span className="font-medium">{MODE_LABEL[(lastResult.mode as Mode) ?? mode]}</span>
              <span className="mx-2">/</span>
              run id：<span className="font-mono">{lastResult.run_id ?? "-"}</span>
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {lastResult.blocked && (
              <div className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
                {lastResult.reason}
              </div>
            )}

            {lastResult.apply_allowed === false && lastResult.apply_block_reason && (
              <div className="space-y-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm dark:bg-amber-950/30">
                <div className="font-medium text-amber-900 dark:text-amber-200">
                  不允許直接 apply：{lastResult.apply_block_reason}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => {
                      setMode("clawback");
                      setConfirmApply(false);
                      execute(true);
                    }}
                  >
                    改用追回 Dry-run
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setMode("correction");
                      execute(true);
                    }}
                  >
                    改用更正 Dry-run
                  </Button>
                </div>
              </div>
            )}

            {lastResult.mode === "clawback" ? (
              <div className="grid gap-3 md:grid-cols-4">
                <ResultMetric label="追回筆數" value={lastResult.clawback_records ?? lastResult.would_clawback_records} />
                <ResultMetric label="追回點數" value={lastResult.clawback_points ?? lastResult.would_clawback_points} />
                <ResultMetric label="影響會員" value={lastResult.distinct_members} />
                <ResultMetric
                  label="clawback batch"
                  value={lastResult.clawback_batch_id ? String(lastResult.clawback_batch_id).slice(0, 8) : "-"}
                />
              </div>
            ) : (
              <div className="grid gap-3 md:grid-cols-4">
                <ResultMetric label="既有筆數" value={summary.total_records} />
                <ResultMetric label="既有點數" value={summary.total_points} />
                <ResultMetric label="已發放筆數" value={summary.released_records} />
                <ResultMetric label="本次應結點數" value={settlementRpc.points ?? settlementRpc.total_points ?? 0} />
              </div>
            )}

            {Array.isArray(lastResult.records) && lastResult.records.length > 0 && (
              <details className="rounded-md border p-3">
                <summary className="cursor-pointer text-sm font-medium">
                  bonus_records 明細（最多 200 筆，本次顯示 {lastResult.records.length} 筆）
                </summary>
                <div className="mt-3 max-h-72 overflow-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>會員</TableHead>
                        <TableHead>獎金類型</TableHead>
                        <TableHead className="text-right">點數</TableHead>
                        <TableHead>批次</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {lastResult.records.slice(0, 200).map((r: any) => (
                        <TableRow key={r.id}>
                          <TableCell className="font-mono text-xs">{String(r.member_id).slice(0, 8)}</TableCell>
                          <TableCell>{r.bonus_type}</TableCell>
                          <TableCell className="text-right">{n(r.bonus_points)}</TableCell>
                          <TableCell className="font-mono text-xs">
                            {r.settlement_batch_id ? String(r.settlement_batch_id).slice(0, 8) : "-"}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </details>
            )}

            <details className="rounded-md border p-3">
              <summary className="cursor-pointer text-sm font-medium">原始 JSON</summary>
              <pre className="mt-3 max-h-96 overflow-auto rounded bg-muted p-3 text-xs">
                {JSON.stringify(lastResult, null, 2)}
              </pre>
            </details>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>重算紀錄</CardTitle>
          <CardDescription>顯示最近 30 筆 bonus_recalculation_runs。</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>時間</TableHead>
                <TableHead>範圍</TableHead>
                <TableHead>目標</TableHead>
                <TableHead>模式</TableHead>
                <TableHead>Dry-run</TableHead>
                <TableHead>狀態</TableHead>
                <TableHead>結果</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {runRows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="py-8 text-center text-muted-foreground">
                    尚無重算紀錄
                  </TableCell>
                </TableRow>
              ) : (
                runRows.map((run) => (
                  <TableRow key={run.id}>
                    <TableCell className="whitespace-nowrap">{new Date(run.created_at).toLocaleString("zh-TW")}</TableCell>
                    <TableCell>{run.scope === "daily" ? "日獎金" : "月獎金"}</TableCell>
                    <TableCell className="font-mono">{run.target_date ?? run.target_yyyymm}</TableCell>
                    <TableCell>{MODE_LABEL[(run.mode as Mode) ?? "preview"]}</TableCell>
                    <TableCell>{run.dry_run ? "是" : "否"}</TableCell>
                    <TableCell>
                      <Badge variant={statusTone(run.status) as any}>{run.status}</Badge>
                    </TableCell>
                    <TableCell className="max-w-md truncate text-xs text-muted-foreground">
                      {run.error ?? JSON.stringify(run.result ?? {})}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <AlertDialog open={confirmApply} onOpenChange={setConfirmApply}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>確認正式執行「{MODE_LABEL[mode]}」？</AlertDialogTitle>
            <AlertDialogDescription>
              {mode === "clawback"
                ? "系統會針對已發放獎金建立負向 clawback bonus_records，並建立獨立批次。此動作不直接寫入 wallet、reward_wallet_logs 或 point_transactions。"
                : mode === "correction"
                ? "系統會重新計算尚未發放的獎金；若目標期間已有 released 紀錄，後端會阻擋並要求先追回。此動作不直接寫入 wallet 或 point_transactions。"
                : "系統會正式套用重算結果，可能新增 waiting_release 或 cancelled bonus_records。此動作不直接發放至錢包。"}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction onClick={() => execute(false)}>確認執行</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function ResultMetric({ label, value }: { label: string; value: unknown }) {
  return (
    <div className="rounded-md border bg-muted/20 p-3">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="mt-1 text-xl font-semibold">{typeof value === "number" ? n(value) : String(value ?? "-")}</div>
    </div>
  );
}
