// 月結共用（前後端皆可用）：已結算判斷、中文提示與差額預覽型別。

export type MonthlySettlementTypeSummary = {
  bonus_type: string;
  active_records: number;
  released_records: number;
  released_points: number;
  pending_records: number;
  pending_points: number;
  failed_records: number;
};

export type MonthlySettlementSummary = {
  ym: string;
  period_start: string;
  period_end: string;
  settled: boolean;
  active_records: number;
  released_points: number;
  pending_points: number;
  settled_at: string | null;
  by_type: MonthlySettlementTypeSummary[];
};

export type MonthlyAlreadySettledResult = {
  ok: false;
  already_settled: true;
  ym: string;
  message: string;
  summary: MonthlySettlementSummary;
};

export type MonthlyBonusDiffRow = {
  member_id: string;
  member_no: string | null;
  name: string | null;
  bonus_type: string;
  released_points: number;
  pending_points: number;
  recalculated_points: number;
  difference: number;
};

export type MonthlyBonusDiffTotals = {
  records: number;
  released_points: number;
  pending_points: number;
  recalculated_points: number;
  difference: number;
  changed_records?: number;
};

export type MonthlyBonusDiffPreview = {
  ok: true;
  read_only: true;
  ym: string;
  period_start: string;
  period_end: string;
  rows: MonthlyBonusDiffRow[];
  by_type: (MonthlyBonusDiffTotals & { bonus_type: string })[];
  totals: MonthlyBonusDiffTotals;
};

/** 該月只要還有未取消的月獎金紀錄，就視為已結算，不可再次執行月結。 */
export function isMonthAlreadySettled(summary: Pick<MonthlySettlementSummary, "active_records"> | null | undefined) {
  return Number(summary?.active_records ?? 0) > 0;
}

export function formatYm(ym: string) {
  return `${ym.slice(0, 4)} 年 ${Number(ym.slice(4, 6))} 月`;
}

export function describeAlreadySettled(summary: MonthlySettlementSummary) {
  const released = Number(summary.released_points ?? 0).toLocaleString("zh-TW");
  const pending = Number(summary.pending_points ?? 0);
  const pendingText = pending > 0 ? `、待發放 ${pending.toLocaleString("zh-TW")} 獎勵點` : "";
  return `${formatYm(summary.ym)}已完成月結，系統未重複發放。已發放 ${released} 獎勵點${pendingText}。如需核對或更正，請先到「重算預覽」查看差額。`;
}

export function buildAlreadySettledResult(summary: MonthlySettlementSummary): MonthlyAlreadySettledResult {
  return {
    ok: false,
    already_settled: true,
    ym: summary.ym,
    message: describeAlreadySettled(summary),
    summary,
  };
}

export function isAlreadySettledResult(result: unknown): result is MonthlyAlreadySettledResult {
  return Boolean(result && typeof result === "object" && (result as any).already_settled === true);
}

/** 台灣時間的上一個月份（YYYYMM）。 */
export function previousMonthYm(now: Date = new Date()) {
  const tw = new Date(now.toLocaleString("en-US", { timeZone: "Asia/Taipei" }));
  const d = new Date(tw.getFullYear(), tw.getMonth() - 1, 1);
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function currentMonthYm(now: Date = new Date()) {
  const tw = new Date(now.toLocaleString("en-US", { timeZone: "Asia/Taipei" }));
  return `${tw.getFullYear()}${String(tw.getMonth() + 1).padStart(2, "0")}`;
}
