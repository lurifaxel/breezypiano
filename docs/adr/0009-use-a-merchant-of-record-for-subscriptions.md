# 9. Use a merchant of record for paid subscriptions

Date: 2026-09-23

## Status

Proposed

## Context

The landing page defines three tiers. Gratis is browser-local, needs no account,
and uses the customer's own OpenAI key. Pianista adds account sync and 100
managed text-AI sessions each month. Virtuoso adds higher managed-AI usage,
managed voice and realtime AI, and advanced practice insights. Virtuoso remains
coming soon, and checkout is not available.

The first paid launch targets adult customers in the EU, UK, US, Canada,
Australia, and New Zealand. The app needs recurring monthly and annual billing
for paid tiers. The founder prefers low operational work for VAT, sales tax,
and other indirect taxes. Payment provider state must not become the app's
authorization model. Supabase has `account_entitlements`, `ai_credit_accounts`,
and `ai_credit_ledger`, but entitlement records have no billing subscription
link yet.

## Decision

Use Paddle as the proposed payment provider and merchant of record. Paddle's
published standard rate is 5% plus $0.50 per checkout transaction. Paddle says
it calculates, collects, and remits indirect taxes, and handles payment-related
refunds, chargebacks, and buyer support. Its hosted customer portal covers
subscription management, invoices, cancellation, and payment updates. The fixed
fee is meaningful at low prices, but minimizes the separate billing and tax
systems the founder must operate.

Keep the landing-page tiers and benefits unchanged. Sell Pianista first. Keep
Virtuoso unavailable until its paid features and limits are ready. Keep Gratis
free, local, and usable without an account. Offer monthly and annual billing
for each paid tier when it is available.

Use provisional launch price hypotheses of $10/month or $100/year for Pianista,
and $15/month or $150/year for Virtuoso. Annual prices equal ten monthly
payments. These USD reference prices are not validated against customer
willingness to pay or managed-AI unit costs. Revisit them after measuring AI
cost per action and running a small pricing test. Use local price overrides
where useful; show applicable tax in checkout. Paddle requires custom pricing
for products priced under $10, so avoid under-$10 prices unless a quote confirms
the resulting economics.

Keep Supabase as the app's entitlement authority. A signed, verified provider
webhook updates a provider-independent account tier and subscription projection.
The app grants capabilities from that projection, never from checkout redirects
or browser-supplied claims. Store provider customer and subscription identifiers
for reconciliation. Deduplicate webhook event IDs and allow event replay.

Use Paddle-hosted checkout and its customer portal for the first release. Support
activation, renewal, plan changes, cancellation, failed payment, refund, and
recovery. Define access timing for payment failures, refunds, and tier changes
before implementation. Reconcile webhook state against Paddle periodically.

Treat 100 monthly managed text-AI sessions as the Pianista-facing allowance.
Use weighted internal credits behind that allowance, calibrated so a standard
text-AI action consumes one session-equivalent. Virtuoso receives a higher
allowance and the voice and realtime capabilities described on the landing page.
Make those exact limits explicit before Virtuoso is sold.

Paddle's merchant-of-record service covers indirect taxes on its transactions.
It does not remove the company's income-tax, accounting, or corporate duties.
Confirm seller approval, payout currency, payout schedule, refund terms, and
dispute terms before enabling live checkout. Paddle lists Sweden among supported
sales markets and SEK among supported payment currencies, but payouts are in
USD, EUR, GBP, AUD, or CAD.

## Considered Options

- **Lemon Squeezy**: Also a merchant of record with subscriptions, a hosted
  portal, and a 5% plus $0.50 headline fee. Its published fee guide lists
  additional fees for international and subscription transactions, plus
  possible non-US payout fees. Its tax convenience is comparable, but Paddle's
  single published standard transaction rate and billing support make it the
  simpler first choice for this app.
- **Stripe Billing and Stripe Tax**: Mature subscription tooling, but regular
  Stripe payments leave the company as merchant of record. Stripe Tax can
  calculate and collect tax, while registrations and filings need separate
  management or paid Tax Complete services. Stripe Managed Payments is a newer
  merchant-of-record option, priced at 3.5% in addition to Stripe payment fees;
  Billing and eligibility may add further conditions. Reconsider if one Stripe
  account and its integration advantages outweigh Paddle's packaged operations.
- **FastSpring**: A merchant-of-record option for subscriptions and digital
  products, but its public pricing is quote-based. Request a quote if Paddle's
  onboarding, payout terms, or actual net proceeds are unsatisfactory.

## Consequences

Paddle receives billing data and handles buyer-facing billing support. The app
must securely verify and process webhooks, map provider prices to internal
tiers, and provide a support path for app-access issues. The app retains its
own subscriber, subscription, and entitlement records, so a future provider
change does not redefine product tiers or app capabilities.

Before live sales, verify the seller account and payout route, finalize prices
and AI limits, and publish subscription, cancellation, refund, and privacy
terms. Tax collection by Paddle does not replace advice about the company's
other tax and accounting obligations.

## Research Sources

- [Paddle pricing](https://www.paddle.com/pricing) describes its $0.50 plus 5%
  standard transaction pricing and included tax and billing services. It also
  requires custom pricing for products under $10.
- [Paddle merchant-of-record and product overview](https://developer.paddle.com/get-started/how-paddle-works/)
  describes subscription lifecycle support, worldwide indirect tax, checkout,
  dispute, and buyer-support functions.
- [Paddle customer portal](https://developer.paddle.com/concepts/sell/customer-portal/)
  documents subscription self-service, invoices, payment updates, and cancellation.
- [Paddle webhook guide](https://developer.paddle.com/webhooks/) documents signed
  notifications and subscription creation, updates, and payment lifecycle events.
- [Paddle supported currencies](https://developer.paddle.com/concepts/sell/supported-currencies/)
  lists SEK as a payment currency and USD, EUR, GBP, AUD, and CAD as payout
  currencies.
- [Paddle supported markets](https://developer.paddle.com/concepts/sell/supported-countries-locales/)
  lists supported buyer markets and tax handling. Seller-country eligibility
  and payout details still require account confirmation.
- [Lemon Squeezy pricing](https://www.lemonsqueezy.com/pricing) and [fee details](https://docs.lemonsqueezy.com/help/getting-started/fees)
  document its headline rate and additional international, subscription, and
  payout fees.
- [Stripe pricing](https://stripe.com/pricing) documents Managed Payments,
  Billing, Payments, and Tax pricing. [Stripe Tax registration docs](https://docs.stripe.com/api/tax/registrations)
  clarify that recording a tax registration does not register the business with
  a tax authority. [Managed Payments terms](https://stripe.com/legal/ssa-services-terms)
  define its tax responsibilities and exceptions.
- [FastSpring pricing](https://fastspring.com/pricing/) and [developer overview](https://developer.fastspring.com/docs/welcome-to-fastspring)
  describe the quote-based commercial model and merchant-of-record service.
- The tier definitions and current checkout notice are in
  [web/app/landing/page.tsx](../../web/app/landing/page.tsx). Supabase's
  entitlement and credit schema is in
  [20260917000000_normalized_account_data.sql](../../supabase/migrations/20260917000000_normalized_account_data.sql).
