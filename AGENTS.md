# Architecture rules

- Build purchase-intake product inserts through `src/lib/purchase-product.ts` so catalog creation stays separate from storefront publication and its defaults remain regression-tested.
- Store member dividend exclusions separately from positive eligibility grants; write through the authenticated super-admin RPC and enforce them before dividend candidate counting and release so grants cannot override exclusions or affect referral rewards.
- Dividend exclusion company checks use explicit company memberships first; only legacy profiles with no memberships may fall back to their assigned current_company_id, preventing imported members from being rejected without widening cross-company access.
- Audit insert guards must use SECURITY INVOKER and validate current_user against trusted server roles so authorized SECURITY DEFINER business transactions can atomically save their audit rows without allowing direct client inserts.
- Referral shares use the dedicated resolver entry and company telephone signup; require same-code referrer-name confirmation before invoking account creation so cancellation has no signup side effects.
- Member management directory, referral pickers, and privileged member actions enforce explicit company memberships first and legacy assigned-company fallback; company changes close dialogs and discard stale requests to prevent cross-company display or edits.
- Pool payouts use the existing skipped_capped status for zero-payable capped members; keep cap regression tests isolated from live data so one member cannot roll back other allocations.
- Monthly responsibility points record per-order contributions in order_points; sales_orders triggers deduct them on delete, cancellation, refund, or proportionally on completed partial returns so voided goods never inflate monthly bonuses.
- Sanitize admin-authored shop HTML with the sanitize-html allowlist on both save and public read so stored markup can never carry scripts or javascript: links.
- Bonus/earnings SECURITY DEFINER RPCs reject direct anon/authenticated callers unless they are the member or an admin/finance role, while nested definer calls stay allowed.
- Resolve parser dependencies through their package exports without global entities aliases so legacy email parsers and modern HTML sanitizers can use their own compatible versions.
- Revoked sign-ins are enforced by a global server-function middleware matching user_sessions by auth session id (survives token refresh), because the generated auth middleware cannot be edited.
- All CSV exports go through table-export formula neutralization so member-controlled text never runs as a spreadsheet formula.
- Order-list outstanding balances use computeOrderPaymentTotals with cash receipts and point offsets; invalidate the list balance query after order changes so list and detail totals agree.
- Quote re-import warnings count exact source markers in company-scoped saved orders plus current-form imports; confirmation must precede form changes, and stale company/closed-dialog requests must be discarded.
- Order edit receipts are append-only, use a stable receipt ID for retries, and validate against fresh cash/point balances before saving; unchanged order items must not be rebuilt so payment-only edits preserve shipment references, and order edits must use `pending`/`partial`/`paid` without overwriting manually marked `payment_status` when no receipt is recorded.
- Products without a non-empty image must be enforced as `inactive` at the database trigger layer and filtered out on storefront queries, while the admin product directory keeps `inactive` and `inactive_no_image` filters searchable.
- Support staff replies are written only by server helpers after admin-role and member-company checks, stored as `agent` messages with the staff sender; member policies allow inserting only their own `user`/`assistant` rows and no updates, so members can never forge or alter staff replies.
