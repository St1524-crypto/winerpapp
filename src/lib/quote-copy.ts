export function taiwanQuoteDate(now = new Date()): string {
  return new Date(now.getTime() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function shiftedQuoteExpiry(quoteDate: string, validUntil: string | null, newDate: string): string {
  if (!validUntil) return "";
  const start = Date.parse(quoteDate);
  const end = Date.parse(validUntil);
  const target = Date.parse(newDate);
  if (![start, end, target].every(Number.isFinite) || end < start) return "";
  return new Date(target + end - start).toISOString().slice(0, 10);
}

type CopySource = {
  customer_name: string;
  customer_phone?: string | null;
  customer_email?: string | null;
  customer_address?: string | null;
  quote_date: string;
  valid_until: string | null;
  bank_account_id?: string | null;
  notes?: string | null;
  payment_terms?: string | null;
  discount_amount?: number | null;
  tax_amount?: number | null;
};
export type QuoteDraftItem = { product_id?: string | null; item_name: string; spec?: string; quantity: number; unit_price: number; discount: number };
type CopyItem = Omit<QuoteDraftItem, "spec" | "discount"> & { spec?: string | null; discount?: number | null };

export function buildQuoteDraft(source?: { quote: CopySource; items: CopyItem[] }, now = new Date()) {
  const quote_date = taiwanQuoteDate(now);
  const q = source?.quote;
  return {
    form: {
      customer_name: q?.customer_name ?? "", customer_phone: q?.customer_phone ?? "",
      customer_email: q?.customer_email ?? "", customer_address: q?.customer_address ?? "",
      quote_date, valid_until: q ? shiftedQuoteExpiry(q.quote_date, q.valid_until, quote_date) : "",
      bank_account_id: q?.bank_account_id ?? "", notes: q?.notes ?? "",
      payment_terms: q?.payment_terms ?? "請於收到報價單後 7 日內匯款至下列帳號。",
      discount_amount: Number(q?.discount_amount ?? 0), tax_amount: Number(q?.tax_amount ?? 0),
    },
    items: source ? source.items.map((it): QuoteDraftItem => ({
      product_id: it.product_id ?? null, item_name: it.item_name, spec: it.spec ?? "",
      quantity: Number(it.quantity), unit_price: Number(it.unit_price), discount: Number(it.discount ?? 0),
    })) : [{ item_name: "", quantity: 1, unit_price: 0, discount: 0 }],
  };
}
