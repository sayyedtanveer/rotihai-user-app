# Customer navigation, screens and API

[Customer README](../README.md)

## Routes and entry guards

[Entry navigator](../src/presentation/user/navigation/UserAppNavigator.tsx) restores identity and delivery area before granting account views. Splash, entry phone, OTP and initial delivery area are conditional entry views. The [customer navigator](../src/presentation/user/navigation/CustomerNavigator.tsx) mounts a native stack and bottom tabs. `Tabs` contains Home, Subscriptions (Subscribe label), Referrals (Invite), Orders and Account (Profile). Stack parameters are declared in [types.ts](../src/presentation/user/navigation/types.ts). Auth-required routes store their intended destination when sending a user to OTP. Payment and tracking can also admit an exact order owned by the guest receipt saved on that device. A generic contact or arbitrary order ID conveys no such access.

```mermaid
flowchart TD
  Start["Startup and session restore"] --> Area["Choose delivery area"]
  Area --> Home["Home and tabs"]
  Home --> Menu["Explore / Catalog / Product"]
  Menu --> Cart["Cart"]
  Cart --> Address["Address"]
  Address --> Checkout["Checkout"]
  Checkout --> Payment["Saved Payment"]
  Payment --> Track["OrderDetails"]
  Checkout --> Recovery["Recovery"]
  Home --> Plans["Subscriptions / Subscribe"]
  Plans --> Payment
  Home --> Protected["Protected account views"]
  Protected --> OTP["Phone and OTP"]
  OTP --> Protected
```

Notification navigation verifies owned order evidence and refreshes status before opening tracking. It is not a general-purpose arbitrary deep-link router. See [NotificationNavigation](../src/presentation/user/navigation/NotificationNavigation.tsx) and [order notification rules](../src/core/notifications/orderNotificationTap.ts).

## Screen inventory

| Route / entry | Source file (under `src/presentation/user/screens`) | User flow and server dependencies | Access and states |
| --- | --- | --- | --- |
| Startup, Launch, Phone, OTP | `StartupSplash.tsx`, `OnboardingScreens.tsx` | Restore identity; enter phone and contact details; request and verify OTP; resume saved destination or enter area flow. | Public. Startup loading, pending/resend, failure and expired session paths. |
| DeliveryArea | `DeliveryAreaScreen.tsx` | Validate pincode against configured delivery areas; select area and enter Home, or return to prior flow. | Public. Invalid/unsupported area, retry and loading. |
| Home, Explore | `DiscoveryScreen.tsx` | Area-scoped kitchens, categories, banners, offers and Craving Buddy; open category/kitchen menu, dish or app tabs. | Public. Loading, no matching kitchens, offline/error, unavailable kitchen. |
| Catalog, Product | `CatalogScreens.tsx` | Explore category/kitchen menu, choose variant and quantity, add dish to basket. Uses kitchen, category and product queries. | Public. Loading, missing product and stock/availability restrictions. |
| Cart | `CartScreen.tsx` | Edit quantities and instructions by kitchen/category, restore saved basket, review estimate, open Address or Checkout. | Public. Empty basket, unavailable item, unverified location, recovery. |
| Address | `AddressScreen.tsx`, `ConfirmAddressScreen.tsx` | Enter structure, geocode and confirm map coordinates; check kitchen coverage and chosen basket; return to checkout or subscription. | Guest and account. Loading, invalid, offline, permission or serviceability errors. |
| Checkout | `CheckoutScreen.tsx` | Review address, schedule, offers and wallet; request quote, submit once, open Payment or recover the existing attempt. | Guest and account, with controls requiring verification where applicable. Block invalid/stale quote, unavailable item, changed slots and ambiguous submission. |
| Payment | `PaymentScreen.tsx` | Load saved order or subscription, reconcile payment and resume provider or existing UPI flow. | Account or exact locally saved guest order proof for ordinary orders. Pending, failure, abandonment, timeout and terminal states. |
| Orders, OrderDetails | `OrderScreens.tsx` | List orders, view status and saved bill, cancel/reorder where permitted, retrieve issued documents. | List requires account. Details accepts matching guest proof. Loading/error/no history and closed/unpaid states. |
| Recovery | `RecoveryScreen.tsx` | Reconcile saved checkout against pending checkout and account orders before restoring. | Account. Missing/multiple records and failures are handled as recovery states. |
| Subscriptions, Subscribe | `SubscriptionScreens.tsx` | Browse plans, review eligibility/address/slot, submit enrollment and go to subscription Payment or details. | Browse public, enrollment requires verified account. Loading, no plans and existing/uncertain request handling. |
| SubscriptionDetails, CustomSubscription | `SubscriptionScreens.tsx` | Read schedule, request pause/resume/renew and supported schedule changes, or request a custom roti plan. | Account. Conflicting, invalid dates, unavailable plans and uncertain results are handled. |
| Account, Profile, Wallet, Referrals, Notifications, Privacy | `AccountScreens.tsx` | Account entry/settings, edit profile, wallet history, invite code, notification controls and privacy. | Account entry and privacy are public. Profile, wallet, referrals and notifications require authentication. Empty history, fetch/mutation error and saved states. |

## API integration

[customerApi](../src/core/api/customerApi.ts) sends JSON with optional bearer auth, timeout/abort and a typed error. Request bodies determine the default GET versus POST. A caller can give an explicit method or request a fresh response. Cached reads are scoped by identity and cannot substitute for fresh financial or auth decisions. Main response models are in [models.ts](../src/core/api/models.ts). Numeric money in the billing quote is integer paise. Never infer successful payment from navigation or a local payment app.

| Method and path | Caller / contract | Authorization and handling |
| --- | --- | --- |
| POST `/api/user/otp/send`, `/api/user/otp/verify` | [Entry navigator](../src/presentation/user/navigation/UserAppNavigator.tsx) and [entry rules](../src/application/user/auth/entryRules.ts). Phone → challenge, then OTP/contact → server session. | Public challenge, verified session on success, throttling/server errors surfaced. |
| GET `/api/user/profile` | Customer provider; server profile binds identity and saved records. | Bearer for account; stale/invalid authorization is distinct from offline recovery. |
| GET `/api/categories`, `/api/chefs/by-location`, `/api/chefs/:id`, `/api/products`, `/api/products/:id`, `/api/products/:id/offer`, `/api/promotional-banners` | Discovery, product, restore and checkout. Category/Chef/Product/ProductOffer/Banner. | Public catalogue; price, stock, variant or promo changes require a fresh review. |
| POST `/api/validate-pincode`, `/api/geocode-full-address`, `/api/calculate-delivery`; GET `/api/admin/delivery-areas` | Delivery area, address and cart. Exact pincode and validated coordinates, configured areas and pricing estimate. | App requests configured areas using a fresh-read header; customer does not acquire admin permissions. |
| GET `/api/payment-settings`, `/api/wallet-settings`, `/api/cart-settings`, `/api/roti-settings`, `/api/admin-settings`, `/api/delivery-slots`; POST `/api/orders/validate-preorder` | Checkout and subscription schedule; settings, slots and backend availability. | Public settings reads and server restrictions. |
| POST `/api/coupons/verify`, `/api/referral/validate`, `/api/checkout/quote` | [Quote rules](../src/application/user/cart/billingQuote.ts) and checkout; quote ID, expiry, item lines, delivery, bill, tax and wallet metadata. | Guest or verified account, depending on operation; changed quotes require re-review. |
| POST `/api/orders`, `/api/orders/recover-attempt`, `/api/orders/:id/cancel`; GET `/api/orders`, `/api/orders/:id`, `/api/orders/active`, `/api/user/orders`, `/api/pending-checkouts/latest` | Order creation, idempotent recovery, account history and tracking. | Depends on saved attempt, session or guest order receipt. Fail closed on uncertain placement and expired access. |
| POST `/api/payments/gateway/orders/:id/session`, `/reconcile` under the same order path; GET `/api/payments/verification-status/:id`; POST `/api/orders/:id/payment-initiated` | [Payment screen](../src/presentation/user/screens/PaymentScreen.tsx). Saved order, session proof and backend verification status. | Owner token or exact guest payment context. SDK callback requests server verification. |
| GET `/api/orders/:id/business-invoices` and its issued document paths | [OrderTaxDocuments](../src/presentation/user/components/OrderTaxDocuments.tsx) and [models](../src/core/api/customerOrderDocuments.ts). | Only authorized issued evidence. Documents and refund displays are not refund initiation. |
| GET `/api/subscription-plans`, `/api/subscriptions`, `/api/subscriptions/:id/schedule`; POST `/api/subscriptions`, `/api/subscriptions/:id/renew`, `/api/custom-subscription/request`; GET `/api/custom-subscription/price-per-roti`, `/api/custom-subscription/requests` | Subscription screens and Subscription/Schedule models. The lifecycle helper sends POST to `/api/subscriptions/:id/pause`, `/api/subscriptions/:id/resume` and `/api/subscriptions/:id/skip-delivery`, and PATCH to `/api/subscriptions/:id/delivery-time`. Payloads carry pause dates, a skipped occurrence and reason, or a new delivery time. | Plans and price can be browsed; account-specific reads and writes require verification. |
| GET `/api/user/wallet`, `/api/user/wallet/transactions`, `/api/user/referrals`, `/api/user/referral-eligibility`, `/api/user/referral-stats`, `/api/referral-settings` | Account/Wallet/Referrals. PUT `/api/user/profile` saves the name/email, POST `/api/user/change-password` updates existing Web credentials, and POST `/api/user/generate-referral` and `/api/user/apply-referral` manage invite codes. The optional news form uses POST `/api/newsletter/subscribe`. See [AccountScreens](../src/presentation/user/screens/AccountScreens.tsx). | Own-account operations use bearer authorization. |
| GET `/api/mobile/push/config`, `/api/mobile/push/history`; POST/DELETE `/api/mobile/push/devices` | [Mobile push](../src/core/notifications/mobilePush.ts). Feature flag, Expo registration/revocation and notice history. | Session or supported revocation proof. Remote delivery depends on provider credentials and device. |
| GET `/api/craving-analytics/config`, `/api/craving-analytics/vocabulary`; POST `/api/craving-analytics/events` | Craving Buddy and consent-gated analytics. Vocabulary contributes reviewed terms; discovery remains catalogue-backed. | Telemetry requires feature availability and consent; avoid exposing transcript or account data. |
