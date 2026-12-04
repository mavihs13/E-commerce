# Z-Collections

A full-stack clothing store built with the MERN stack: a customer storefront, an admin panel and a REST API, with card and UPI payments through Stripe and Razorpay.

| App | Folder | Stack |
|---|---|---|
| Storefront | [`frontend/`](frontend/) | React 19, Vite, Tailwind CSS, React Router |
| Admin panel | [`admin/`](admin/) | React 19, Vite, Tailwind CSS |
| API | [`Backend/`](Backend/) | Node.js, Express 5, MongoDB (Mongoose), zod |

```
frontend (store) ─┐   REST + Socket.io   ┌─► MongoDB    users, products, orders
                  ├─► Backend API ───────┼─► Cloudinary product images
admin (panel) ────┘                      ├─► Stripe / Razorpay payments
                                         └─► Claude API  AI stylist (optional)
```

## Features

**Customers:** search products, filter by category, type, size in stock and colour, sort, and browse page by page · see which sizes are sold out or nearly gone · product details (material, fit, care…) · cart kept in the browser before logging in and added to their account when they log in · wishlist · account page with saved delivery addresses to pick at checkout · forgot password by email · email confirmation before the first order · checkout with cash on delivery, Stripe or Razorpay (UPI, cards) · order tracking timeline · cancel an order until it ships (paid orders are refunded automatically) · ask to return an order within 7 days of delivery · emails when an order is placed, ships, is out for delivery, is delivered, cancelled, returned or refunded.

Customers also get reviews and star ratings (from people who bought the product) with a fit summary and size guide · discount codes at checkout · recently viewed products and "frequently bought together" · a UPI-first checkout · an in-app notification inbox for order updates, new arrivals and changes to products they saved.

**Live updates:** while the store or admin panel is open, order changes and notifications arrive as they happen over Socket.io: a customer sees their order move to Shipped, the admin sees new orders, cancellations and return requests appear, with menu badges and dashboard figures updating in place. Without a live connection (see [Live updates](#live-updates)) both apps check every 60 seconds and when they regain focus.

**AI stylist:** a chat on the storefront that finds clothes in the catalogue and suggests outfits ("something for a summer wedding under ₹3,000"), answering with product cards. It uses Claude with two read-only tools: a catalogue search (category, type, size in stock, price, words) and a "show these products" tool, so it only ever shows real products in stock. It's switched off until you add an API key; see [AI stylist](#ai-stylist).

**Installable app:** the storefront is a PWA. Shoppers can install it from the browser (or the "Install the app" button in the footer), it opens like an app, and without a connection it still opens and shows the catalogue they last loaded. Carts, orders and accounts are never stored offline.

**Admin:** a dashboard (sales by day, best sellers, order statuses, payment methods, discount codes, reviews, low stock, compared with the previous 7, 30 or 90 days) · add and edit products with up to four images (replace or remove each one) · stock per size · list and remove products · orders with search, payment and date filters and paging · move orders through packing, shipping and delivery · cancel an order with a reason · a returns queue to approve or reject requests · retry a refund the payment service refused, or record a cash refund paid by hand · discount codes with what each has given and sold · review moderation (hide, reply, delete) · in-app alerts for new orders, customer cancellations and returns, and failed refunds.

**How the backend keeps it safe**
- Order totals are calculated on the server from product prices in the database; prices sent by the browser are ignored.
- Stock can't be oversold: each order takes its items with a single conditional update per size, so two customers can't both buy the last one. If an online payment fails or is cancelled, the items go back in stock.
- Payments are confirmed with Stripe or Razorpay themselves (session lookup / HMAC signature check), never from a flag in the URL. Signed webhooks from both record payments even when the customer closes the tab before coming back to the store.
- Online orders left unpaid for 30 minutes are removed and their stock is returned. A payment that arrives for an order already removed is refunded automatically.
- Marking an order paid, cancelling, refunding and deciding a return are each done with one conditional update, so a double click or a repeated webhook can't refund twice or return stock twice.
- Every request body is validated with zod; unknown fields are dropped.
- Passwords are hashed with bcrypt; login tokens expire (7 days for customers, 1 day for the admin). Changing or resetting a password logs out every other session.
- Password reset and email confirmation links are single-use and expire (1 hour / 24 hours). Only a SHA-256 hash of each link's token is stored. Asking for a reset gives the same answer whether or not the email has an account.

## Running it locally

**You need:** Node.js 20.19 or later, a MongoDB database ([Atlas](https://www.mongodb.com/atlas) free tier works), a [Cloudinary](https://cloudinary.com) account and a [Stripe](https://stripe.com) test key. Razorpay is optional.

```bash
# 1. API
cd Backend
cp .env.example .env      # fill in the values (see below)
npm install
npm run server            # http://localhost:4004

# 2. Storefront (new terminal)
cd frontend
cp .env.example .env
npm install
npm run dev               # http://localhost:5173

# 3. Admin panel (new terminal)
cd admin
cp .env.example .env
npm install
npm run dev               # http://localhost:5174
```

### Environment variables

`Backend/.env` ([example](Backend/.env.example)):

| Variable | What it is |
|---|---|
| `PORT` | API port, default `4004` |
| `MONGODB_URL` | Connection string **without** a database name or `?options`; the app adds `/e-commerce` |
| `JWT_SECRET` | Long random string used to sign login tokens |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Login for the admin panel |
| `CLOUDINARY_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_SECRET_KEY` | Cloudinary credentials |
| `STRIPE_SECRET_KEY` | Stripe secret key (`sk_test_...` for testing) |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | Optional; without them Razorpay checkout says it isn't configured |
| `STORE_URL` | The storefront's address, for links in emails (default `http://localhost:5173`) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | Any SMTP service (Resend, Brevo, Gmail…) for account and order emails. Leave `SMTP_HOST` empty in development and the emails, links included, are printed in the API's console. |
| `STRIPE_WEBHOOK_SECRET` | Signing secret of the Stripe webhook (`whsec_...`); see below |
| `RAZORPAY_WEBHOOK_SECRET` | The secret you choose when adding the Razorpay webhook; see below |
| `CRON_SECRET` | Only for hosts that don't keep the server running, such as Vercel; see below |
| `STORE_TIMEZONE` | Time zone the dashboard counts days in (default `Asia/Kolkata`) |
| `ANTHROPIC_API_KEY` | Optional; turns on the AI stylist (see below) |
| `STYLIST_ENABLED` | `false` switches the stylist off even with a key; `true` switches it on without one, using an `ant auth login` sign-in (local development) |
| `STYLIST_MODEL`, `STYLIST_EFFORT` | Model and effort level for the stylist (default `claude-opus-5-5`, `low`) |
| `STYLIST_LIMIT` | Stylist messages each shopper (or guest address) can send per hour (default 30) |

`frontend/.env` and `admin/.env`: `VITE_BACKEND_URL=http://localhost:4004`. Add `VITE_LIVE_UPDATES=false` when the API runs somewhere that can't keep connections open (see below).

### Live updates

The API serves Socket.io on the same port as the REST routes. Each app connects with its login token: a customer hears only about their own orders and notifications, the admin panel about every order and the admin inbox. The server sends small "this changed" events and the apps fetch the details through the normal API, so nothing new is exposed.

This needs a server that stays running, such as `npm start` locally or on Render or Railway. Vercel's serverless functions can't hold the connection, so if the API runs there, set `VITE_LIVE_UPDATES=false` in both apps; they then check for news every 60 seconds instead.

### AI stylist

The stylist is off until the API can reach Claude. For local development, the quickest way is to sign in with the Anthropic CLI (`ant auth login`, which opens your browser) and set `STYLIST_ENABLED=true` in `Backend/.env`. On a server, create an API key in the [Claude Console](https://platform.claude.com/) and set `ANTHROPIC_API_KEY` instead. The "Ask our stylist" button then appears on the storefront.

- It runs Claude Opus 5.5 at low effort with server-side refusal fallbacks, and caches the instructions between steps of a reply. Each reply takes a few model calls (search, show, answer); the API console prints the token count of every reply.
- The model can only read the catalogue: it searches products and chooses which to show. Every tool input is checked before it runs, and the cards are built from the database, not from the model's words.
- Each shopper, or each address for guests, can send 30 messages an hour (`STYLIST_LIMIT`). Only the latest 20 messages of a chat are sent, and leaving the page stops the answer being generated.

### Upgrading a database from v1

v1 stored sizes as a plain list (`["S", "M"]`); v2 keeps a stock count per size. Until existing products are converted they show no sizes, and the API prints a warning when it starts. Convert them once:

```bash
cd Backend
npm run migrate:sizes -- --dry-run     # see what would change
npm run migrate:sizes -- --stock=10    # convert, giving every size 10 in stock
```

Then set the real stock for each product from the admin panel (List → Edit).

Customer accounts need no conversion. Accounts made before v2 count as having a confirmed email, so existing customers aren't asked to confirm before ordering.

### Payment webhooks

Without webhooks, a payment is only recorded when the customer comes back to the store after paying. Set them up so it's recorded either way:

- **Stripe:** Dashboard → Developers → Webhooks → add an endpoint `https://<your-api>/api/webhook/stripe` with the events `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired` and `refund.updated`. Put its signing secret in `STRIPE_WEBHOOK_SECRET`. Locally: `stripe listen --forward-to localhost:4004/api/webhook/stripe` prints a secret to use.
- **Razorpay:** Dashboard → Settings → Webhooks → add `https://<your-api>/api/webhook/razorpay` with the events `order.paid`, `refund.processed` and `refund.failed`, and a secret of your choice. Put the same secret in `RAZORPAY_WEBHOOK_SECRET`.

Each webhook answers 503 until its secret is set.

### Removing unpaid orders

When the API runs as a normal server (`npm start`), it checks every 5 minutes for online orders left unpaid for 30 minutes, asks Stripe or Razorpay whether they were paid after all, and removes the rest. On Vercel the server doesn't keep running, so set `CRON_SECRET` and have a scheduler (Vercel Cron, or a free one such as cron-job.org) call `GET /api/cron/expire-orders` with the header `Authorization: Bearer <CRON_SECRET>`, ideally every 5–15 minutes. Without `CRON_SECRET` that URL is switched off.

### Test payments

- **Stripe:** card `4242 4242 4242 4242`, any future expiry date, any CVC.
- **Razorpay:** use test-mode keys; the checkout window offers test UPI and card options.

## Tests and checks

```bash
cd Backend
npm test          # API tests against an in-memory MongoDB; Stripe, Razorpay and Cloudinary are mocked
npm run lint
```

The frontends have `npm run lint` and `npm run build`. GitHub Actions runs all of these on every push and pull request ([workflow](.github/workflows/ci.yml)).

## API overview

All endpoints are under `/api`. Customer routes need a `token` header from login; admin routes need the admin token. Responses look like `{ success, message, ... }`.

| Method | Path | Who | Purpose |
|---|---|---|---|
| POST | `/user/register`, `/user/login` | anyone | Create account / log in |
| POST | `/user/admin` | anyone | Admin login |
| POST | `/user/forgot-password`, `/user/reset-password` | anyone | Email a reset link / set a new password with it |
| POST | `/user/verify-email` | anyone | Confirm an email with the emailed link |
| POST | `/user/resend-verification` | customer | Send the confirmation link again |
| POST | `/user/profile`, `/user/profile/update`, `/user/change-password` | customer | Account details, change name, change password |
| POST | `/user/address/add`, `/address/update`, `/address/remove`, `/address/default` | customer | Saved addresses (up to 10; the first is the default) |
| POST | `/user/wishlist/add`, `/user/wishlist/remove` | customer | Wishlist (product ids come with the profile) |
| POST | `/notification/list`, `/notification/unread`, `/notification/read`, `/notification/read-all`, `/notification/remove` | customer | Page, count, read or dismiss personal inbox notifications |
| POST | `/admin-notification/list`, `/admin-notification/unread`, `/admin-notification/read`, `/admin-notification/read-all`, `/admin-notification/remove` | admin | Read and manage the shared admin alert inbox |
| GET | `/product/list` | anyone | Products: all of them, or searched, filtered and paged (see below) |
| GET | `/product/filters` | anyone | Colours, sizes and price range on offer, for the filter menus |
| POST | `/product/single` | anyone | One product |
| POST | `/product/add`, `/product/update`, `/product/remove` | admin | Add / edit (multipart, up to 4 images) / remove |
| POST | `/cart/get`, `/cart/add`, `/cart/update` | customer | Read and change the saved cart |
| POST | `/cart/merge` | customer | Add the cart from before login to the saved one (within stock) |
| POST | `/order/place` | customer | Cash-on-delivery order (this and the two below need a confirmed email) |
| POST | `/order/stripe`, `/order/verifyStripe` | customer | Stripe checkout and confirmation |
| POST | `/order/razorpay`, `/order/verifyRazorpay` | customer | Razorpay checkout and confirmation |
| POST | `/order/userorders` | customer | The customer's orders, with what can be done with each (`canCancel`, `canReturn`, `returnBy`) |
| POST | `/order/cancel` | customer | Cancel before shipping; paid orders are refunded |
| POST | `/order/return` | customer | Ask to return a delivered order (within 7 days) |
| POST | `/order/list`, `/order/status` | admin | All orders, newest first / move an order to the next delivery step |
| POST | `/order/admin-cancel` | admin | Cancel an order with a reason shown to the customer |
| POST | `/order/return/decide` | admin | Approve (restock and refund) or reject a return |
| POST | `/order/refund` | admin | Retry a failed refund, or record a cash refund as paid |
| POST | `/webhook/stripe`, `/webhook/razorpay` | payment service | Signed payment and refund events |
| GET | `/cron/expire-orders` | scheduler | Remove online orders left unpaid (needs `CRON_SECRET`) |
| GET | `/review/list` | anyone | A product's reviews (visible ones), sorted and paged, with a rating summary |
| POST | `/review/mine`, `/review/save`, `/review/remove` | customer | Their review of a product they bought |
| POST | `/review/admin/list`, `/admin/hide`, `/admin/reply`, `/admin/remove` | admin | Moderate reviews: hide or show, reply as the store, delete |
| GET | `/coupon/offers` | anyone | Public discount codes, for the cart |
| POST | `/coupon/apply` | customer | Check a code against the cart |
| POST | `/coupon/list`, `/add`, `/update`, `/edit`, `/remove` | admin | Manage discount codes; the list includes orders, discount given and sales per code |
| GET | `/product/together` | anyone | Products often bought with this one |
| POST | `/admin/stats` | admin | Dashboard figures for the last 7, 30 or 90 days |
| POST | `/admin/attention` | admin | Counts for the menu badges: orders to send, returns and refunds waiting |
| GET | `/stylist/status` | anyone | Whether the AI stylist is switched on |
| POST | `/stylist/chat` | anyone (rate limited) | Send the chat so far; the answer streams back as server-sent events: `status`, `text`, `products`, then `done` or `error` |

Live updates use Socket.io on the same address. Connect with `auth: { token }`; the server sends `order` (`{ orderId, removed }`), `notification` (the new message) and `notifications:changed` (read or dismissed elsewhere).

`GET /api/product/list` takes these optional query parameters:

| Parameter | Example | Meaning |
|---|---|---|
| `q` | `q=linen shirt` | Search name, colour, material and description; best matches first. A half-typed word matches part of the name. |
| `category`, `subCategory`, `color` | `category=Men,Women` | Any of these values |
| `size` | `size=M,L` | Has one of these sizes **in stock** |
| `minPrice`, `maxPrice` | `minPrice=500` | Price range |
| `bestSeller`, `inStock` | `inStock=true` | Only best sellers / only products with stock |
| `sort` | `sort=price-asc` | `relevant`, `newest`, `price-asc` or `price-desc` |
| `page`, `limit` | `page=2&limit=12` | One page (limit up to 48); the response adds `total`, `page` and `pages` |

Without `page` or `limit` every matching product is returned, as in v1.

## Project layout

```
Backend/
  app.js            Express app (routes, middleware); used by the tests
  Server.js         Loads .env, connects MongoDB and Cloudinary, starts the server
  controllers/      Route handlers
  middleware/       Auth, validation, uploads, error handling
  models/           Mongoose schemas
  routes/           Route definitions
  services/         Order actions, order lists, notifications, live updates (realtime.js), the AI stylist (stylist.js)
  utils/            Order pricing and statuses, stock, payments, emails, Cloudinary helpers
  validation/       zod request schemas
  scripts/          One-off maintenance (migrate-sizes.js)
  tests/            Vitest + Supertest API tests
frontend/src/       Storefront: pages/, Components/ (Stylist.jsx, AppStatus.jsx…), Context/ShopContext.jsx (shared state)
admin/src/          Admin panel: pages/ (Dashboard, Orders, Returns, Products, Coupons, Reviews, Notifications), components/
```
