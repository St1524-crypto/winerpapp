import { describe, expect, it } from "vitest";
import { formatProductSection, pickRelevantProducts } from "./support-products";

const products = [
  { name: "藻油2535素食軟膠囊60粒", sku: "YBL-HEALTH-0055", price: 1500, stock: 0, short_description: null, category: null },
  { name: "ST源晶源倍力Msc01", sku: "YBL-HEALTH-IMP0052", price: "3600.00", stock: 71, short_description: null, category: null },
];

describe("AI 客服報價取最新商品資料", () => {
  it("問句裡提到商品名稱的一部分就找得到該商品", () => {
    expect(pickRelevantProducts(products, "源倍力價格").map((p) => p.sku)).toEqual(["YBL-HEALTH-IMP0052"]);
    expect(pickRelevantProducts(products, "源倍力有貨嗎?").map((p) => p.sku)).toEqual(["YBL-HEALTH-IMP0052"]);
  });
  it("追問沒提商品時沿用前一則會員訊息提到的商品", () => {
    expect(pickRelevantProducts(products, "多少錢？", ["你好", "想問藻油"]).map((p) => p.sku)).toEqual(["YBL-HEALTH-0055"]);
  });
  it("找不到商品時不回傳任何商品", () => {
    expect(pickRelevantProducts(products, "運費多少")).toEqual([]);
  });
  it("商品段落帶出目前售價與庫存", () => {
    const text = formatProductSection(pickRelevantProducts(products, "源倍力價格"), true);
    expect(text).toContain("售價 NT$3600");
    expect(text).toContain("庫存 71");
  });
});
