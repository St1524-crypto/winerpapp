/** AI 客服的商品資料：每次回答都用當下資料庫的售價與庫存，不沿用舊對話。 */
export type SupportProduct = {
  name: string;
  sku: string;
  price: number | string;
  stock: number;
  short_description: string | null;
  category: string | null;
};

export const PRICE_RULE = `- 價格與庫存只能引用本次提供的「商品資料庫」。對話紀錄裡先前提到的價格或庫存可能已經過期，一律不要沿用；兩者不同時以「商品資料庫」為準。
- 「商品資料庫」沒有列出的商品，不要報價，請說明需要由專人確認。
- 以純文字回覆，不要使用 ** 或 # 這類 Markdown 符號。`;

const normalize = (s: string) => s.toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, "");

/** 兩段文字最長的連續相同字數。 */
function longestCommon(a: string, b: string) {
  if (!a || !b) return 0;
  let best = 0;
  let prev = new Array<number>(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i++) {
    const cur = new Array<number>(b.length + 1).fill(0);
    for (let j = 1; j <= b.length; j++) {
      if (a[i - 1] === b[j - 1]) {
        cur[j] = prev[j - 1] + 1;
        if (cur[j] > best) best = cur[j];
      }
    }
    prev = cur;
  }
  return best;
}

/**
 * 依會員這次的問題挑出相關商品；問題沒提到商品（例如「價格多少？」）時，
 * 才參考前幾則會員訊息。至少要連續 2 個字相同才算相關。
 */
export function pickRelevantProducts<T extends { name: string; sku: string }>(
  products: readonly T[],
  message: string,
  earlierUserMessages: readonly string[] = [],
  limit = 8,
): T[] {
  const rank = (text: string) => {
    const q = normalize(text);
    return products
      .map((p, index) => ({
        p,
        index,
        score: Math.max(longestCommon(q, normalize(p.name)), longestCommon(q, normalize(p.sku))),
      }))
      .filter((r) => r.score >= 2)
      .sort((a, b) => b.score - a.score || a.index - b.index)
      .slice(0, limit)
      .map((r) => r.p);
  };
  const direct = rank(message);
  if (direct.length > 0) return direct;
  for (const earlier of [...earlierUserMessages].reverse()) {
    const hit = rank(earlier);
    if (hit.length > 0) return hit;
  }
  return [];
}

export function formatProductSection(products: readonly SupportProduct[], matched: boolean) {
  if (products.length === 0) return "（目前查無相關商品資料，請勿報價）";
  const head = matched
    ? "以下是「商品資料庫」目前的最新資料（售價與庫存以此為準）："
    : "「商品資料庫」找不到會員詢問的商品；以下僅為目前的精選商品，若不是會員問的商品請勿套用其價格：";
  return `${head}\n${products
    .map(
      (p) =>
        `- ${p.name}（SKU:${p.sku}，分類：${p.category ?? "—"}，售價 NT$${Number(p.price)}，庫存 ${p.stock}）${
          p.short_description ? `｜${p.short_description}` : ""
        }`,
    )
    .join("\n")}`;
}
