import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Eye, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { adminPreviewMonthlyBonusDiff } from "@/lib/bonus.functions";
import { bonusTypeLabel } from "@/lib/bonus-labels";
import { formatYm, previousMonthYm, type MonthlyBonusDiffPreview } from "@/lib/monthly-settlement";

function n(value: unknown) {
  return Number(value ?? 0).toLocaleString("zh-TW");
}

function Diff({ value }: { value: number }) {
  if (!value) return <span className="tabular-nums text-muted-foreground">0</span>;
  return (
    <span className={`font-semibold tabular-nums ${value > 0 ? "text-emerald-600" : "text-destructive"}`}>
      {value > 0 ? "+" : ""}
      {n(value)}
    </span>
  );
}

/** 月獎金差額預覽（唯讀）：列出已發放與重算後的各類月獎金差額，不修改點數也不發放。 */
export function MonthlyBonusDiffPreviewCard({ initialYm }: { initialYm?: string }) {
  const preview = useServerFn(adminPreviewMonthlyBonusDiff);
  const [ym, setYm] = useState(initialYm ?? previousMonthYm());
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<MonthlyBonusDiffPreview | null>(null);
  const autoRan = useRef(false);

  async function run(target: string) {
    if (!/^\d{6}$/.test(target)) {
      toast.error("月份格式錯誤，請輸入 6 位數字，例如 202611");
      return;
    }
    setBusy(true);
    try {
      const res = (await preview({ data: { yyyymm: target } })) as MonthlyBonusDiffPreview;
      setResult(res);
    } catch (error: any) {
      toast.error(error?.message ?? "月獎金差額預覽失敗");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (initialYm && !autoRan.current) {
      autoRan.current = true;
      run(initialYm);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialYm]);

  const totals = result?.totals;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2">
          月獎金差額預覽
          <Badge variant="secondary">唯讀</Badge>
        </CardTitle>
        <CardDescription>
          用目前的資料重新試算該月的月獎金，與已發放金額逐筆比對。只查看，不會修改點數、錢包或發放獎金；單位為獎勵點。
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-end gap-2">
          <div className="space-y-2">
            <Label htmlFor="diff-ym">月份 YYYYMM</Label>
            <Input
              id="diff-ym"
              className="w-36"
              inputMode="numeric"
              maxLength={6}
              value={ym}
              onChange={(e) => setYm(e.target.value.replace(/\D/g, "").slice(0, 6))}
            />
          </div>
          <Button onClick={() => run(ym)} disabled={busy}>
            {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Eye className="mr-2 h-4 w-4" />}
            預覽差額
          </Button>
        </div>

        {result && totals ? (
          <div className="space-y-4" data-testid="monthly-diff-result">
            <div
              className={`rounded-md border p-3 text-sm ${
                totals.difference === 0 && !totals.changed_records
                  ? "border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30"
                  : "border-amber-300 bg-amber-50 dark:bg-amber-950/30"
              }`}
            >
              {formatYm(result.ym)}：已發放 {n(totals.released_points)}、待發放 {n(totals.pending_points)}、重算後{" "}
              {n(totals.recalculated_points)}，差額 {totals.difference > 0 ? "+" : ""}
              {n(totals.difference)} 獎勵點
              {totals.difference === 0 && !totals.changed_records
                ? "。與已發放一致，不需要追回或補發。"
                : `。共有 ${n(totals.changed_records)} 筆不一致，請確認後再決定是否走追回或更正流程。`}
            </div>

            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>獎金類別</TableHead>
                    <TableHead className="text-right">筆數</TableHead>
                    <TableHead className="text-right">已發放</TableHead>
                    <TableHead className="text-right">待發放</TableHead>
                    <TableHead className="text-right">重算後</TableHead>
                    <TableHead className="text-right">差額</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {result.by_type.map((t) => (
                    <TableRow key={t.bonus_type}>
                      <TableCell>{bonusTypeLabel(t.bonus_type)}</TableCell>
                      <TableCell className="text-right tabular-nums">{n(t.records)}</TableCell>
                      <TableCell className="text-right tabular-nums">{n(t.released_points)}</TableCell>
                      <TableCell className="text-right tabular-nums">{n(t.pending_points)}</TableCell>
                      <TableCell className="text-right tabular-nums">{n(t.recalculated_points)}</TableCell>
                      <TableCell className="text-right"><Diff value={t.difference} /></TableCell>
                    </TableRow>
                  ))}
                  <TableRow className="bg-muted/40 font-semibold">
                    <TableCell>合計</TableCell>
                    <TableCell className="text-right tabular-nums">{n(totals.records)}</TableCell>
                    <TableCell className="text-right tabular-nums">{n(totals.released_points)}</TableCell>
                    <TableCell className="text-right tabular-nums">{n(totals.pending_points)}</TableCell>
                    <TableCell className="text-right tabular-nums">{n(totals.recalculated_points)}</TableCell>
                    <TableCell className="text-right"><Diff value={totals.difference} /></TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </div>

            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>會員編號</TableHead>
                    <TableHead>會員</TableHead>
                    <TableHead>獎金類別</TableHead>
                    <TableHead className="text-right">已發放</TableHead>
                    <TableHead className="text-right">待發放</TableHead>
                    <TableHead className="text-right">重算後</TableHead>
                    <TableHead className="text-right">差額</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {result.rows.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="py-6 text-center text-muted-foreground">
                        此月份沒有已發放或重算後的月獎金。
                      </TableCell>
                    </TableRow>
                  ) : (
                    result.rows.map((r) => (
                      <TableRow key={`${r.member_id}-${r.bonus_type}`}>
                        <TableCell className="font-mono text-xs">{r.member_no ?? "—"}</TableCell>
                        <TableCell>{r.name ?? "—"}</TableCell>
                        <TableCell>{bonusTypeLabel(r.bonus_type)}</TableCell>
                        <TableCell className="text-right tabular-nums">{n(r.released_points)}</TableCell>
                        <TableCell className="text-right tabular-nums">{n(r.pending_points)}</TableCell>
                        <TableCell className="text-right tabular-nums">{n(r.recalculated_points)}</TableCell>
                        <TableCell className="text-right"><Diff value={r.difference} /></TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
