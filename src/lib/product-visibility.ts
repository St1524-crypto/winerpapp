export type ProductStatusFilter =
  | "all"
  | "active"
  | "inactive"
  | "inactive_no_image"
  | "draft"
  | "sold_out"
  | "low_stock";

export function hasProductImage(product: { image?: string | null } | null | undefined): boolean {
  return Boolean(product?.image && product.image.trim().length > 0);
}

export function resolveProductStatusForImage(status: string, hasImage: boolean): string {
  if (!hasImage && status === "active") return "inactive";
  return status;
}

export function isStorefrontVisibleProduct(
  product: { status?: string | null; image?: string | null; wholesale_only?: boolean | null } | null | undefined,
  options?: { allowWholesaleOnly?: boolean },
): boolean {
  if (!product || product.status !== "active") return false;
  if (!hasProductImage(product)) return false;
  if (!options?.allowWholesaleOnly && product.wholesale_only === true) return false;
  return true;
}