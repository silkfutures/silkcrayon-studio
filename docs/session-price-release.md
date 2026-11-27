# Session prices and 1 December 2026

Standard recording and pass prices switch at 00:00 Europe/London on 1 December 2026. The website and Stripe Checkout creation calculate the price independently of the customer's submission. Existing bookings and purchased passes keep their agreed prices. Discounted Checkout Sessions have an expiry no later than the cutoff. Stripe requires at least 30 minutes before expiry, so new discounted sessions cannot be opened from 23:29 on 30 November until midnight. Checkouts already open can be completed before their stated expiry.

Owners can edit the agreed price from the payment section of a session. The original amount and each change are recorded. A price reduction can produce an overpayment. Any refund or collection requires a separate action. Unpaid and partly paid bookings default to an adjustment email. The payment link expires when the revision changes and opens a Checkout Session for the current balance.

The studio can record a revised balance paid by bank transfer, cash or another offline method from the same payment section. Stripe payments remain separate receipt rows. For a session linked to an open invoice, review and reissue the invoice through Invoicing before collecting any amount. Links issued by another payment provider must be withdrawn with that provider.

## Deployment and rollback

Apply `supabase/20261127132000_session_price_adjustments.sql` before promoting the matching Vercel deployment. The migration is transactional. It adds booking columns and routines with service-role-only access and leaves existing amounts intact.

Before any adjusted session or associated checkout exists, the previous Vercel deployment can be restored. Leave the additive schema in place during an application rollback. The earlier deployment uses compatible booking and payment columns. Restore the dated pricing code before the December cutoff if the previous deployment is rolled back.

After adjustments or revised checkouts exist, keep the balance route, ledger handling and webhook active so existing payments settle correctly. To stop further adjustments while preparing a fix, revoke execution of the adjustment function:

```sql
revoke execute on function public.adjust_session_price(uuid, uuid, timestamptz, integer, text, uuid, text, uuid[], boolean) from service_role;
```

Re-enable it with the corresponding `grant execute` after verification. To restore an individual session's agreed price, use the price editor to make a new audited adjustment. Keep the original adjustment and payment history.
