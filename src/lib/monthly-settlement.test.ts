import { describe, expect, it } from "vitest";
import {
  buildAlreadySettledResult,
  isAlreadySettledResult,
  isMonthAlreadySettled,
  previousMonthYm,
  type MonthlySettlementSummary,
} from "./monthly-settlement";

const november: MonthlySettlementSummary = {
  ym: "202611",
  period_start: "2026-11-01",
  period_end: "2026-11-30",
  settled: true,
  active_records: 9,
  released_points: 3162,
  pending_points: 0,
  settled_at: "2026-12-14T02:50:00Z",
  by_type: [],
};

describe("已結算月份不可重複月結", () => {
  it("有未取消的月獎金紀錄即視為已結算", () => {
    expect(isMonthAlreadySettled(november)).toBe(true);
    expect(isMonthAlreadySettled({ active_records: 0 })).toBe(false);
    expect(isMonthAlreadySettled(null)).toBe(false);
  });

  it("提示為中文並帶出已發放點數與重算預覽", () => {
    const result = buildAlreadySettledResult(november);
    expect(isAlreadySettledResult(result)).toBe(true);
    expect(result.message).toContain("2026 年 11 月已完成月結");
    expect(result.message).toContain("未重複發放");
    expect(result.message).toContain("已發放 3,162 獎勵點");
    expect(result.message).toContain("重算預覽");
    expect(result.message).not.toContain("待發放");
  });

  it("有待發放點數時一併顯示", () => {
    const result = buildAlreadySettledResult({ ...november, pending_points: 500 });
    expect(result.message).toContain("待發放 500 獎勵點");
  });

  it("正常月結結果不會被當成已結算", () => {
    expect(isAlreadySettledResult({ ok: true, batch_id: "x" })).toBe(false);
  });
});

describe("重算預覽預設月份", () => {
  it("以台灣時間取上個月，跨年也正確", () => {
    expect(previousMonthYm(new Date("2026-12-22T10:00:00Z"))).toBe("202611");
    expect(previousMonthYm(new Date("2027-01-05T10:00:00Z"))).toBe("202612");
    // UTC 11/30 17:00 已是台灣 12/1
    expect(previousMonthYm(new Date("2026-11-30T17:00:00Z"))).toBe("202611");
  });
});
