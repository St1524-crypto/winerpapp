import { describe, expect, it } from "vitest";
import {
  hasProductImage,
  isStorefrontVisibleProduct,
  resolveProductStatusForImage,
} from "./product-visibility";

describe("product image off-shelf visibility rules", () => {
  it("treats null, empty, and whitespace-only image values as missing", () => {
    expect(hasProductImage({ image: null })).toBe(false);
    expect(hasProductImage({ image: "" })).toBe(false);
    expect(hasProductImage({ image: "   " })).toBe(false);
    expect(hasProductImage({ image: "https://winerp.app/img/p1.jpg" })).toBe(true);
  });

  it("forces active products without an image to inactive while preserving draft/inactive", () => {
    expect(resolveProductStatusForImage("active", false)).toBe("inactive");
    expect(resolveProductStatusForImage("draft", false)).toBe("draft");
    expect(resolveProductStatusForImage("inactive", false)).toBe("inactive");
    expect(resolveProductStatusForImage("active", true)).toBe("active");
  });

  it("hides image-less or inactive products from the storefront", () => {
    expect(isStorefrontVisibleProduct({ status: "active", image: null, wholesale_only: false })).toBe(false);
    expect(isStorefrontVisibleProduct({ status: "active", image: "   ", wholesale_only: false })).toBe(false);
    expect(isStorefrontVisibleProduct({ status: "inactive", image: "https://winerp.app/p.jpg", wholesale_only: false })).toBe(false);
    expect(isStorefrontVisibleProduct({ status: "active", image: "https://winerp.app/p.jpg", wholesale_only: true })).toBe(false);
    expect(isStorefrontVisibleProduct({ status: "active", image: "https://winerp.app/p.jpg", wholesale_only: true }, { allowWholesaleOnly: true })).toBe(true);
    expect(isStorefrontVisibleProduct({ status: "active", image: "https://winerp.app/p.jpg", wholesale_only: false })).toBe(true);
  });
});