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

**Customers:** browse, search and filter products · pick sizes · cart saved to their account · checkout with cash on delivery, Stripe or Razorpay (UPI, cards) · order history with status.

**Admin:** add products with up to four images · list and remove products · see all orders and update their status.

**How the backend keeps it safe**
- Order totals are calculated on the server from product prices in the database; prices sent by the browser are ignored.
- Payments are confirmed with Stripe or Razorpay themselves (session lookup / HMAC signature check), never from a flag in the URL.
- Every request body is validated with zod; unknown fields are dropped.
- Passwords are hashed with bcrypt; login tokens expire (7 days for customers, 1 day for the admin).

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

`frontend/.env` and `admin/.env`: `VITE_BACKEND_URL=http://localhost:4004`

### Test payments

- **Stripe:** card `4242 4242 4242 4242`, any future expiry date, any CVC.
- **Razorpay:** use test-mode keys; the checkout window offers test UPI and card options.

## Tests and checks

```bash
cd Backend
npm test          # 58 API tests against an in-memory MongoDB; Stripe, Razorpay and Cloudinary are mocked
npm run lint
```

The frontends have `npm run lint` and `npm run build`. GitHub Actions runs all of these on every push and pull request ([workflow](.github/workflows/ci.yml)).

## API overview

All endpoints are under `/api`. Customer routes need a `token` header from login; admin routes need the admin token. Responses look like `{ success, message, ... }`.

| Method | Path | Who | Purpose |
|---|---|---|---|
| POST | `/user/register`, `/user/login` | anyone | Create account / log in |
| POST | `/user/admin` | anyone | Admin login |
| GET | `/product/list` | anyone | All products |
| POST | `/product/single` | anyone | One product |
| POST | `/product/add`, `/product/remove` | admin | Add (multipart, up to 4 images) / remove |
| POST | `/cart/get`, `/cart/add`, `/cart/update` | customer | Read and change the saved cart |
| POST | `/order/place` | customer | Cash-on-delivery order |
| POST | `/order/stripe`, `/order/verifyStripe` | customer | Stripe checkout and confirmation |
| POST | `/order/razorpay`, `/order/verifyRazorpay` | customer | Razorpay checkout and confirmation |
| POST | `/order/userorders` | customer | The customer's orders |
| POST | `/order/list`, `/order/status` | admin | All orders / change status |

## Project layout

```
Backend/
  app.js            Express app (routes, middleware); used by the tests
  Server.js         Loads .env, connects MongoDB and Cloudinary, starts the server
  controllers/      Route handlers
  middleware/       Auth, validation, uploads, error handling
  models/           Mongoose schemas
  routes/           Route definitions
  utils/            Order pricing, Cloudinary helpers
  validation/       zod request schemas
  tests/            Vitest + Supertest API tests
frontend/src/       Storefront: pages/, Components/, Context/ShopContext.jsx (shared state)
admin/src/          Admin panel: pages/ (Add, List, Orders), components/
```
