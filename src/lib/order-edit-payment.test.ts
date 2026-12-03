import { describe, expect, it } from "vitest";
import { previewOrderEditPayment, resolveEditedOrderPaymentStatus } from "./order-edit-payment";

describe("editing an order with an additional payment", () => {
  const input = { totalAmount: 127200, payments: [{ amount: 50000, payment_status: "paid" }], pointPayments: [], amount: "20000" };
  it("adds this payment to existing receipts instead of replacing them", () => {
    const result = previewOrderEditPayment(input);
    expect(result.after.cashPaid).toBe(70000);
    expect(result.after.unpaid).toBe(57200);
    expect(result.paymentStatus).toBe("partial");
  });
  it("marks exact settlement paid, including point offsets", () => {
    const result = previewOrderEditPayment({ ...input, pointPayments: [{ amount_offset: 10000, status: "applied" }], amount: "67200" });
    expect(result.after.unpaid).toBe(0);
    expect(result.paymentStatus).toBe("paid");
  });
  it("rejects payments above the edited order's outstanding amount", () => {
    expect(() => previewOrderEditPayment({ ...input, totalAmount: 60000 })).toThrow();
  });
  it.each(["-1", "NaN", "Infinity"])("rejects invalid payment %s", (amount) => {
    expect(() => previewOrderEditPayment({ ...input, amount })).toThrow();
  });
  it("allows saving without an additional receipt", () => {
    const result = previewOrderEditPayment({ ...input, amount: "" });
    expect(result.amount).toBe(0);
    expect(result.after.cashPaid).toBe(50000);
  });
  it("uses pending rather than unpaid when no receipts cover the order", () => {
    const result = previewOrderEditPayment({ totalAmount: 1000, payments: [], pointPayments: [], amount: "0" });
    expect(result.paymentStatus).toBe("pending");
  });
});

describe("preserving and updating payment_status on order edit", () => {
  it("preserves manually marked paid status when editing without receipts", () => {
    expect(resolveEditedOrderPaymentStatus({
      currentStatus: "paid", previousTotal: 1000, nextTotal: 1000,
      payments: [], pointPayments: [], paymentRecorded: false,
    })).toBeNull();
    expect(resolveEditedOrderPaymentStatus({
      currentStatus: "paid", previousTotal: 1000, nextTotal: 1050,
      payments: [], pointPayments: [], paymentRecorded: false,
    })).toBeNull();
  });
  it("preserves manually marked paid status backed by partial receipts", () => {
    expect(resolveEditedOrderPaymentStatus({
      currentStatus: "paid", previousTotal: 1000, nextTotal: 1050,
      payments: [{ amount: 500, payment_status: "paid" }], pointPayments: [], paymentRecorded: false,
    })).toBeNull();
  });
  it("preserves pending status when editing without recording a payment", () => {
    expect(resolveEditedOrderPaymentStatus({
      currentStatus: "pending", previousTotal: 1000, nextTotal: 1050,
      payments: [], pointPayments: [], paymentRecorded: false,
    })).toBeNull();
  });
  it("moves a receipt-settled paid order to partial when total increases", () => {
    expect(resolveEditedOrderPaymentStatus({
      currentStatus: "paid", previousTotal: 1000, nextTotal: 1050,
      payments: [{ amount: 1000, payment_status: "completed" }], pointPayments: [], paymentRecorded: false,
    })).toBe("partial");
  });
  it("settles a receipt-backed partial order to paid when total drops to received amount", () => {
    expect(resolveEditedOrderPaymentStatus({
      currentStatus: "partial", previousTotal: 1000, nextTotal: 500,
      payments: [{ amount: 500, payment_status: "completed" }], pointPayments: [], paymentRecorded: false,
    })).toBe("paid");
  });
  it("recalculates status when a payment is recorded during edit", () => {
    expect(resolveEditedOrderPaymentStatus({
      currentStatus: "pending", previousTotal: 1000, nextTotal: 1000,
      payments: [{ amount: 400, payment_status: "completed" }], pointPayments: [], paymentRecorded: true,
    })).toBe("partial");
    expect(resolveEditedOrderPaymentStatus({
      currentStatus: "partial", previousTotal: 1000, nextTotal: 1000,
      payments: [{ amount: 1000, payment_status: "completed" }], pointPayments: [], paymentRecorded: true,
    })).toBe("paid");
  });
});