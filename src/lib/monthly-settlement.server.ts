import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  buildAlreadySettledResult,
  currentMonthYm,
  isMonthAlreadySettled,
  type MonthlyBonusDiffPreview,
  type MonthlySettlementSummary,
} from "@/lib/monthly-settlement";

type MonthlySettlementSource = "admin" | "cron";

type MonthlySettlementInput = {
  yyyymm?: string;
  createdBy?: string | null;
  source?: MonthlySettlementSource;
};

export async function getMonthlySettlementSummary(yyyymm: string): Promise<MonthlySettlementSummary> {
  const { data, error } = await (supabaseAdmin as any).rpc("monthly_settlement_summary", {
    _yyyymm: yyyymm,
  });
  if (error) throw new Error(error.message);
  return data as MonthlySettlementSummary;
}

/** 唯讀：以目前資料試算月獎金並與已發放比對差額，不寫入任何獎金、點數或錢包。 */
export async function previewMonthlyBonusDiff(yyyymm: string): Promise<MonthlyBonusDiffPreview> {
  const { data, error } = await (supabaseAdmin as any).rpc("preview_monthly_bonus_diff", {
    _yyyymm: yyyymm,
  });
  if (error) throw new Error(error.message);
  return data as MonthlyBonusDiffPreview;
}

export async function settleMonthlyBonus({
  yyyymm,
  createdBy = null,
  source = "admin",
}: MonthlySettlementInput = {}) {
  const targetYm = yyyymm ?? currentMonthYm();

  // 已結算月份不可再次執行：回傳中文提示與已發放點數，並留下操作紀錄。
  const summary = await getMonthlySettlementSummary(targetYm);
  if (isMonthAlreadySettled(summary)) {
    const blocked = buildAlreadySettledResult(summary);
    const { error: auditError } = await supabaseAdmin.from("audit_logs").insert({
      user_id: createdBy,
      action: "monthly_settlement_blocked_already_settled",
      entity: "bonus_settlement_batches",
      entity_id: null,
      metadata: {
        ym: targetYm,
        source,
        released_points: summary.released_points,
        pending_points: summary.pending_points,
        active_records: summary.active_records,
        settled_at: summary.settled_at,
        by_type: summary.by_type,
      },
    } as any);
    if (auditError) console.error("monthly settlement block audit failed", auditError.message);
    return blocked;
  }

  const { data, error } = await (supabaseAdmin as any).rpc("settle_monthly_bonus", {
    _yyyymm: targetYm,
    _created_by: createdBy,
    _source: source,
  });
  if (error) throw new Error(error.message);
  return data;
}
