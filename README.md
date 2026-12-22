# TurfBook API: Express + MongoDB server

This is the REST API for **TurfBook**, a booking app for football, futsal, cricket and badminton turfs in Bangladesh.

**The problem.** Most turfs are booked over phone calls and Facebook messages. Players can't see free hours, owners keep a notebook, two teams sometimes turn up for the same hour, and advance payment is a screenshot. TurfBook shows free hours online, takes payment when you book and makes double booking impossible.

| | Link |
|---|---|
| Live site | https://turfbook-client-snowy.vercel.app |
| Live API | https://turfbook-server-ebon.vercel.app |
| Server repo (this one) | https://github.com/NizamChy/turfbook-server |
| Client repo | https://github.com/NizamChy/turfbook-client |

## Demo logins

| Role | Email | Password |
|---|---|---|
| Admin | admin@turfbook.com | Admin@123 |
| Turf owner | owner@turfbook.com | Owner@123 |
| Player | player@turfbook.com | Player@123 |

Stripe runs in test mode: card `4242 4242 4242 4242`, any future expiry date, any CVC.

The demo accounts are shared, so the API refuses to block them or change their role (403). To try those admin actions, use an account you register yourself.

## Roles

- **Player**: books and pays for turf hours, sees their own bookings and payments.
- **Owner**: manages their own turfs, and approves, cancels or completes bookings on them.
- **Admin**: manages users (role, block), and sees all turfs, bookings and payments.

## Features

- **Auth with JWT:**
  - Email/password login. Passwords are hashed with bcrypt.
  - Google sign-in: the server verifies the Firebase ID token with `firebase-admin`, then issues its own JWT.
  - The JWT goes into an httpOnly cookie.
- **Middleware on every private route:**
  - `verifyToken` checks the JWT and loads the user. It refuses blocked users.
  - `verifyRole('owner', 'admin')` and the shortcuts `verifyAdmin`, `verifyOwner`, `verifyPlayer` check the role.
- **Ownership checks:** an owner can only edit or delete their own turfs and only manage bookings on them. A player can only cancel their own bookings. An admin can do all of it.
- **Validation:** every request body and query string goes through a Zod schema (`src/validators/schemas.ts`). A bad request gets a 400 with a message for each field.
- **Server-side search, filter, sort, pagination** on turfs, bookings, payments and users.
- **Booking business rules:**
  - **No double booking:** a partial unique index on `{turf, date, slot}`, counted for every booking that isn't cancelled. The database itself rejects the second booking, so two requests at the same moment can't both win. The API answers 409.
  - Only hours inside the turf's opening time. No past dates or past hours (Bangladesh time, UTC+6).
  - An unpaid booking holds the hour for 35 minutes (Stripe Checkout expires after 30), then it is released.
  - Status flow: player `pending → cancelled`; owner/admin `paid → approved / cancelled`, `approved → completed / cancelled`. `completed` is only allowed after the hour has passed.
  - A turf with paid or approved bookings can't be deleted.
- **Stripe payments:**
  - The server creates the Checkout Session from the price in the database, so the browser never sends the amount.
  - After paying, the client sends the session id and the server asks Stripe directly whether it was paid and whether the amount matches.
  - Verifying is idempotent: the session id is unique, so a payment can't be counted twice.
- **Stats per role** for the dashboard charts: player booking status counts, owner revenue for the last 7 days, admin revenue for the last 6 months.

## Tech stack

TypeScript (strict), Node.js 24, Express 5, MongoDB Atlas + Mongoose 9, jsonwebtoken, bcryptjs, cookie-parser, Zod 4, Stripe, firebase-admin. Deployed on Vercel as a serverless function (Mumbai region, close to the Atlas cluster).

## Where the token is stored, and why

The JWT (`{ id, role }`, valid 7 days) is set as an **httpOnly cookie** named `token` (`SameSite=Lax`, `Secure` in production).

- **httpOnly:** JavaScript in the page can't read the cookie, so an XSS bug can't steal it. A token in localStorage could be stolen.
- **No extra client code:** the browser sends the cookie on its own, so the client never touches the token.
- **Blocks take effect at once:** `verifyToken` loads the user from the database on each request, so a block or role change works immediately.

The client calls this API through a Next.js rewrite (`/api/*` on the client domain). That makes the cookie first-party; see the client README for that design decision.

## One design decision: the database enforces "no double booking"

The easy way is to check "is this hour free?" and then insert. But two players clicking at the same moment can both pass the check before either insert lands.

Instead, `Booking` has a **partial unique index**:

```js
bookingSchema.index(
  { turf: 1, date: 1, slot: 1 },
  { unique: true, partialFilterExpression: { status: { $in: ACTIVE_STATUS } } }
);
// ACTIVE_STATUS = ['pending', 'paid', 'approved', 'completed']
```

MongoDB lets only one active booking exist per turf, date and hour. The loser gets duplicate key error 11000, which the error handler turns into **409 "This slot was just booked by someone else. Please pick another one."**. Cancelled bookings don't count, so a cancelled hour can be booked again.

## API

Base URL: `/api`. 🔒 means the route needs login; the role is shown in brackets.

| Method | Path | Who | What |
|---|---|---|---|
| POST | `/auth/register` | public | Sign up as player or owner |
| POST | `/auth/login` | public | Email/password login, sets cookie |
| POST | `/auth/google` | public | Firebase ID token → our JWT cookie |
| POST | `/auth/logout` | public | Clears the cookie |
| GET | `/auth/me` | 🔒 any | Current user |
| PATCH | `/auth/me` | 🔒 any | Update name, phone, photo |
| GET | `/turfs` | public | List with `search, sport, city, minPrice, maxPrice, sort, page, limit` |
| GET | `/turfs/cities` | public | Cities for the filter |
| GET | `/turfs/:id` | public | One turf |
| GET | `/turfs/:id/slots?date=` | public | Free and taken hours for a day |
| GET | `/turfs/mine` | 🔒 owner | Owner's turfs |
| POST | `/turfs` | 🔒 owner | Add a turf |
| PATCH / DELETE | `/turfs/:id` | 🔒 owner (own) / admin | Edit / delete a turf |
| POST | `/bookings` | 🔒 player | Create a pending booking |
| GET | `/bookings/my` | 🔒 player | Booking history with payment status |
| GET | `/bookings/owner` | 🔒 owner | Bookings on my turfs |
| GET | `/bookings` | 🔒 admin | All bookings |
| PATCH | `/bookings/:id/status` | 🔒 by role | Move along the status flow |
| DELETE | `/bookings/:id` | 🔒 player (own) / admin | Remove a cancelled booking |
| POST | `/payments/checkout` | 🔒 player | Stripe Checkout URL for a booking |
| POST | `/payments/verify` | 🔒 player | Confirm with Stripe, mark booking paid |
| GET | `/payments/my` | 🔒 player | My payments |
| GET | `/payments` | 🔒 admin | All payments + total |
| GET | `/admin/users` | 🔒 admin | Users with search, role filter, pagination |
| PATCH | `/admin/users/:id/role` | 🔒 admin | Change role |
| PATCH | `/admin/users/:id/block` | 🔒 admin | Block / unblock |
| GET | `/stats` | 🔒 any | Dashboard cards and chart data for my role |

## Run it locally

```bash
git clone https://github.com/NizamChy/turfbook-server
cd turfbook-server
cp .env.example .env    # fill in the values
npm install
npm run seed -- --reset # demo users, turfs, bookings, payments
npm run dev             # http://localhost:5000 (tsx watch, restarts on save)
npm run typecheck       # tsc --noEmit; tsx and Vercel run the .ts files directly
```

| Variable | What it is |
|---|---|
| `MONGODB_URI`, `DB_NAME` | MongoDB Atlas connection |
| `JWT_SECRET` | Long random string; the client needs the same one |
| `CLIENT_URL` | Client URL, for CORS and Stripe redirects |
| `FIREBASE_PROJECT_ID` | To verify Google sign-in tokens |
| `STRIPE_SECRET_KEY` | Stripe test key (`sk_test_...`) |

## Project structure

```
api/index.ts        Vercel entry (exports the Express app)
src/app.ts          middleware, routes, 404 and error handler
src/routes/         all routes in one file, with their guards
src/middleware/     verifyToken, verifyRole, validate (Zod), errorHandler
src/controllers/    auth, turf, booking, payment, admin, stats
src/models/         User, Turf, Booking, Payment
src/validators/     Zod schemas
src/utils/          token cookie, Bangladesh time, booking holds, Firebase check
src/types/          adds req.user and req.valid to Express's Request type
scripts/seed.ts     demo data
```
