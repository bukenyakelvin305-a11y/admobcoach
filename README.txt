AdMob Giants — Cloudflare Pages + D1 + NardoPay

WHAT IS INCLUDED
- Public marketing and free lesson pages.
- Phone + password registration and sign-in.
- Registration automatically creates a signed-in account.
- Secure HttpOnly session cookie and account page.
- NardoPay hosted checkout in UGX (merchant account currency must be UGX).
- Signed NardoPay webhook verification using the exact raw request body.
- Idempotent payment event storage and automatic course activation only after a verified completed payment.
- WhatsApp support contact: +256 741 169 506.

DEPLOYMENT
1. Push the full project to GitHub and connect the repository to Cloudflare Pages. Ensure the functions/ directory is included so Pages Functions deploy.
2. Create a Cloudflare D1 database and bind it to the Pages project using binding name DB.
3. For a NEW database, run schema.sql in the D1 console.
   If you already have the ORIGINAL AdMob Giants D1 database, back it up and run migration_existing_d1.sql once. Do not run both.
4. In Cloudflare Pages → Settings → Variables and Secrets, add these server-side values (never commit them to GitHub):
   - NARDOPAY_API_KEY = API key created in NardoPay Dashboard → Developer Tools → API Keys.
   - NARDOPAY_WEBHOOK_SECRET = signing secret from NardoPay Dashboard → Developer Tools → Webhooks. This is NOT the API key.
   - NARDOPAY_LIVE_MODE = false while testing with a NardoPay test key; change to true only when switching to a live key.
   - ADMIN_KEY = a separate strong random secret for the legacy admin endpoint.
5. Confirm your NardoPay account profile currency is UGX. The API uses the account currency in preference to a currency supplied in the request.
6. Deploy/redeploy after binding D1 and adding the variables/secrets.
7. In NardoPay Dashboard → Developer Tools → Webhooks, configure the webhook URL as:
   https://YOUR-DOMAIN/api/nardopay-webhook
   Copy the webhook signing secret into NARDOPAY_WEBHOOK_SECRET. The application includes webhook_url when it creates each payment link.
8. Test with a NardoPay test API key and a signed test payment/webhook. Use NARDOPAY_LIVE_MODE=false. Confirm the webhook reaches Cloudflare and the correct account is activated. Only then switch to a live key and set NARDOPAY_LIVE_MODE=true.

PAYMENT FLOW
- The server chooses the package and price; browser-submitted prices are never trusted.
- Mentorship: UGX 38,200 (USD 9.99). Buy APP: UGX 191,400 (USD 50).
- Cloudflare creates a unique NardoPay hosted payment link for each order.
- The link includes a server-generated order_id and webhook URL.
- The browser return page never grants access. Only a correctly signed payment.completed webhook with matching order ID, exact amount, currency and live/test mode activates access.
- Duplicate webhook deliveries are ignored using transaction_id + event as a unique key.
- Customer payment methods shown by NardoPay depend on the buyer's market and merchant account eligibility. Uganda options are documented by NardoPay; check the account's live checkout before launch.

SIGN-IN
- Registration requires name, email, international phone number and a password of at least 8 characters.
- Registration creates an account and signs the user in automatically.
- Existing accounts can continue using their phone and password after the existing-database migration.
- Passwords are stored as salted PBKDF2 hashes. Session tokens are stored hashed in D1 and sent only as HttpOnly cookies.

WHATSAPP
- Customer support link uses +256 741 169 506.
- This is a public support contact, not a payment credential.

IMPORTANT BEFORE GOING LIVE
- The NardoPay account holder must complete any identity/business verification required by NardoPay and be eligible to receive payments. Have an eligible adult account holder manage the merchant account and payout setup.
- Keep NARDOPAY_API_KEY, NARDOPAY_WEBHOOK_SECRET and ADMIN_KEY only in Cloudflare encrypted secrets. Never put them in HTML, browser JavaScript, GitHub, screenshots or chat messages.
- Add Cloudflare rate limiting for /api/login and /api/register, and plan password reset plus phone/email ownership verification before broad public launch.
- Publish privacy, terms and refund information.
- Test registration → sign-in → test checkout → signed webhook → account activation.
- The Buy APP package describes a service. Confirm the exact scope and delivery timeline before accepting payment.
- AdMob Giants is independent and not affiliated with Google. No earnings or platform approvals are guaranteed.


V12: Customer accounts, registration, sign-in, member dashboard and password recovery have been removed. NardoPay hosted checkout remains enabled. Customers enter their name and WhatsApp number at checkout; verified payments are recorded and fulfilment is handled manually by the AdMob Giants team. Existing D1 tables may remain unused. Keep DB binding and NARDOPAY_API_KEY, NARDOPAY_WEBHOOK_SECRET, NARDOPAY_LIVE_MODE settings.


IMPORTANT: FIX FOR D1 FOREIGN KEY ERROR (GUEST CHECKOUT)
This version removes the old orders.phone -> users.phone foreign-key requirement because checkout no longer creates customer accounts. Before deploying this version, open Cloudflare Dashboard > Workers & Pages > D1 > your DB > Console and run the SQL in migration_guest_checkout.sql. This migration preserves existing orders and does not delete the D1 database. Do not run schema.sql against an existing database. Deploy the website files after the migration completes.
