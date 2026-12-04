# Z-Collections

A full-stack clothing store built with the MERN stack: a customer storefront, an admin panel and a REST API, with card and UPI payments through Stripe and Razorpay.

| App | Folder | Stack |
|---|---|---|
| Storefront | [`frontend/`](frontend/) | React 19, Vite, Tailwind CSS, React Router |
| Admin panel | [`admin/`](admin/) | React 19, Vite, Tailwind CSS |
| API | [`Backend/`](Backend/) | Node.js, Express 5, MongoDB (Mongoose), zod |

```
frontend (store) ─┐                      ┌─► MongoDB    users, products, orders
                  ├─► Backend REST API ──┼─► Cloudinary product images
admin (panel) ────┘                      └─► Stripe / Razorpay payments
```

## Features

**Customers:** search products, filter by category, type, size in stock and colour, sort, and browse page by page · see which sizes are sold out or nearly gone · product details (material, fit, care…) · cart kept in the browser before logging in and added to their account when they log in · wishlist · account page with saved delivery addresses to pick at checkout · forgot password by email · email confirmation before the first order · checkout with cash on delivery, Stripe or Razorpay (UPI, cards) · order history with status.

**Admin:** add and edit products with up to four images (replace or remove each one) · stock per size · list and remove products · see all orders and update their status.

**How the backend keeps it safe**
- Order totals are calculated on the server from product prices in the database; prices sent by the browser are ignored.
- Stock can't be oversold: each order takes its items with a single conditional update per size, so two customers can't both buy the last one. If an online payment fails or is cancelled, the items go back in stock.
- Payments are confirmed with Stripe or Razorpay themselves (session lookup / HMAC signature check), never from a flag in the URL.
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
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | Any SMTP service (Resend, Brevo, Gmail…) for password reset and confirmation emails. Leave `SMTP_HOST` empty in development and the emails, links included, are printed in the API's console. |

`frontend/.env` and `admin/.env`: `VITE_BACKEND_URL=http://localhost:4004`

### Upgrading a database from v1

v1 stored sizes as a plain list (`["S", "M"]`); v2 keeps a stock count per size. Until existing products are converted they show no sizes, and the API prints a warning when it starts. Convert them once:

```bash
cd Backend
npm run migrate:sizes -- --dry-run     # see what would change
npm run migrate:sizes -- --stock=10    # convert, giving every size 10 in stock
```

Then set the real stock for each product from the admin panel (List → Edit).

Customer accounts need no conversion. Accounts made before v2 count as having a confirmed email, so existing customers aren't asked to confirm before ordering.

### Test payments

- **Stripe:** card `4242 4242 4242 4242`, any future expiry date, any CVC.
- **Razorpay:** use test-mode keys; the checkout window offers test UPI and card options.

## Tests and checks

```bash
cd Backend
npm test          # 105 API tests against an in-memory MongoDB; Stripe, Razorpay and Cloudinary are mocked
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
| GET | `/product/list` | anyone | Products: all of them, or searched, filtered and paged (see below) |
| GET | `/product/filters` | anyone | Colours, sizes and price range on offer, for the filter menus |
| POST | `/product/single` | anyone | One product |
| POST | `/product/add`, `/product/update`, `/product/remove` | admin | Add / edit (multipart, up to 4 images) / remove |
| POST | `/cart/get`, `/cart/add`, `/cart/update` | customer | Read and change the saved cart |
| POST | `/cart/merge` | customer | Add the cart from before login to the saved one (within stock) |
| POST | `/order/place` | customer | Cash-on-delivery order (this and the two below need a confirmed email) |
| POST | `/order/stripe`, `/order/verifyStripe` | customer | Stripe checkout and confirmation |
| POST | `/order/razorpay`, `/order/verifyRazorpay` | customer | Razorpay checkout and confirmation |
| POST | `/order/userorders` | customer | The customer's orders |
| POST | `/order/list`, `/order/status` | admin | All orders / change status |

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
  utils/            Order pricing, stock reservation, Cloudinary helpers
  validation/       zod request schemas
  scripts/          One-off maintenance (migrate-sizes.js)
  tests/            Vitest + Supertest API tests
frontend/src/       Storefront: pages/, Components/, Context/ShopContext.jsx (shared state)
admin/src/          Admin panel: pages/ (Add, Edit, List, Orders), components/ (ProductForm shared by Add and Edit)
```
