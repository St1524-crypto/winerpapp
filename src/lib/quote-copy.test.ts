import { describe, expect, it } from "vitest";
import { buildQuoteDraft, shiftedQuoteExpiry, taiwanQuoteDate } from "./quote-copy";

describe("報價單複製", () => {
  it.each([
    "  第一行  保留空白\n\n第二行\t保留定位字元\n  ",
    "第一行\r\n第二行\r\n",
    "中文、符號 & < > \" ' 😀",
    "",
  ])("備註逐字複製，不刪減空白、換行或符號：%j", (notes) => {
    const source = { quote: { customer_name: "測試客戶", quote_date: "2026-11-01", valid_until: null, notes }, items: [] };
    const draft = buildQuoteDraft(source);
    expect(draft.form.notes).toBe(notes);
    expect(JSON.parse(JSON.stringify(draft.form)).notes).toBe(notes);
    draft.form.notes = "修改新單備註";
    expect(source.quote.notes).toBe(notes);
  });
  it("台灣凌晨採用當日而非 UTC 前一天", () => {
    expect(taiwanQuoteDate(new Date("2026-12-27T16:01:00Z"))).toBe("2026-12-28");
  });
  it("保留原有效天數並跨年順延", () => {
    expect(shiftedQuoteExpiry("2026-11-01", "2026-11-08", "2026-12-28")).toBe("2027-01-04");
  });
  it("相同日期保持零天有效期", () => {
    expect(shiftedQuoteExpiry("2026-11-01", "2026-11-01", "2026-12-28")).toBe("2026-12-28");
  });
  it("沒有有效期維持空白，異常負天數不帶入", () => {
    expect(shiftedQuoteExpiry("2026-11-01", null, "2026-12-28")).toBe("");
    expect(shiftedQuoteExpiry("2026-11-08", "2026-11-01", "2026-12-28")).toBe("");
  });
  it("複製內容但不沿用原單或明細身分、狀態及建立時間", () => {
    const source = { quote: {
      id: "old", quote_no: "QOLD", status: "converted", converted_order_id: "order", created_at: "old-time",
      customer_name: "測試客戶", quote_date: "2026-11-01", valid_until: "2026-11-08", notes: "備註",
      discount_amount: 50, tax_amount: 20,
    }, items: [{ id: "old-item", quote_id: "old", item_name: "商品", spec: "規格", quantity: 2, unit_price: 100, discount: 10 }] };
    const draft = buildQuoteDraft(source, new Date("2026-12-28T00:44:00Z"));
    expect(draft.form).toMatchObject({ customer_name: "測試客戶", quote_date: "2026-12-28", valid_until: "2027-01-04", notes: "備註", discount_amount: 50, tax_amount: 20 });
    expect(draft.items).toEqual([{ product_id: null, item_name: "商品", spec: "規格", quantity: 2, unit_price: 100, discount: 10 }]);
    for (const key of ["id", "quote_no", "status", "converted_order_id", "created_at"]) expect(draft.form).not.toHaveProperty(key);
    expect(source.quote.status).toBe("converted");
  });
});
