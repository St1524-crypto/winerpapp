import { Link } from "@tanstack/react-router";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { bonusTypeLabel } from "@/lib/bonus-labels";
import { formatYm, type MonthlyAlreadySettledResult } from "@/lib/monthly-settlement";

function n(value: unknown) {
  return Number(value ?? 0).toLocaleString("zh-TW");
}

/** 已結算月份再次執行月結時的中文提示：顯示已發放點數並引導到重算預覽。 */
export function MonthlyAlreadySettledDialog({
  result,
  onClose,
}: {
  result: MonthlyAlreadySettledResult | null;
  onClose: () => void;
}) {
  const summary = result?.summary;
  return (
    <AlertDialog open={Boolean(result)} onOpenChange={(open) => { if (!open) onClose(); }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{summary ? `${formatYm(summary.ym)}已結算` : "此月份已結算"}</AlertDialogTitle>
          <AlertDialogDescription>{result?.message}</AlertDialogDescription>
        </AlertDialogHeader>
        {summary ? (
          <div className="space-y-2 text-sm">
            <div className="overflow-hidden rounded-md border">
              <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] gap-x-4 bg-muted/50 px-3 py-2 text-xs font-medium text-muted-foreground">
                <span>獎金類別</span>
                <span className="text-right">已發放</span>
                <span className="text-right">待發放</span>
              </div>
              {summary.by_type.map((t) => (
                <div key={t.bonus_type} className="grid grid-cols-[minmax(0,1fr)_auto_auto] gap-x-4 border-t px-3 py-2">
                  <span className="min-w-0 truncate">{bonusTypeLabel(t.bonus_type)}</span>
                  <span className="text-right tabular-nums">{n(t.released_points)}</span>
                  <span className="text-right tabular-nums">{n(t.pending_points)}</span>
                </div>
              ))}
              <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] gap-x-4 border-t bg-muted/30 px-3 py-2 font-semibold">
                <span>合計（獎勵點）</span>
                <span className="text-right tabular-nums">{n(summary.released_points)}</span>
                <span className="text-right tabular-nums">{n(summary.pending_points)}</span>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">這次操作已記入後台操作紀錄，沒有發放或更動任何點數。</p>
          </div>
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel>關閉</AlertDialogCancel>
          {summary ? (
            <Button asChild>
              <Link to="/admin/bonuses/recalculation" search={{ ym: summary.ym }} onClick={onClose}>
                前往重算預覽
              </Link>
            </Button>
          ) : null}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
