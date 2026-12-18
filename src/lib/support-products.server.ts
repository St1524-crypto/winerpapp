import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { isStorefrontVisibleProduct } from "./product-visibility";
import { formatProductSection, pickRelevantProducts, type SupportProduct } from "./support-products";

const PAGE = 500;

/** 每次提問都重新讀取上架商品的最新售價與庫存，回傳給 AI 的商品段落。 */
export async function buildSupportProductSection(message: string, earlierUserMessages: string[] = []) {
  const all: (SupportProduct & { featured: boolean | null })[] = [];
  for (let page = 0; page < 4; page++) {
    const { data, error } = await supabaseAdmin
      .from("products")
      .select("name, sku, price, stock, short_description, category, status, image, wholesale_only, featured")
      .eq("status", "active")
      .order("updated_at", { ascending: false })
      .order("id", { ascending: true })
      .range(page * PAGE, page * PAGE + PAGE - 1);
    if (error) {
      console.error("support product lookup failed", error.message);
      return formatProductSection([], false);
    }
    const rows = data ?? [];
    all.push(...rows.filter((p) => isStorefrontVisibleProduct(p)));
    if (rows.length < PAGE) break;
  }
  const matched = pickRelevantProducts(all, message, earlierUserMessages);
  if (matched.length > 0) return formatProductSection(matched, true);
  const featured = [...all].sort((a, b) => Number(b.featured ?? false) - Number(a.featured ?? false)).slice(0, 6);
  return formatProductSection(featured, false);
}
