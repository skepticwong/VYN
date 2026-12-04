# vyn

The premiere site for VYN: live shows (big and invite-only), fashion, art and music drops made with collaborators, a Journal of articles and poems, and seat-map ticketing.

## Stack

- Backend: Python, FastAPI, SQLAlchemy. SQLite in development, PostgreSQL in production.
- Frontend: React and Vite, hash routes, no UI framework. Font: Plus Jakarta Sans.

## Run it locally

From the repository root:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r backend\requirements.txt
python -m backend.seed          # optional: sample content, all marked "Sample"
uvicorn backend.app:app --reload
```

In a second terminal:

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. The seed prints the code for the sample invite-only event (`sample-invite`).

## Pages

| Route | What it is |
| --- | --- |
| `#/` | Home: live premiere or countdown to the next one, latest drop, collaborators, Journal |
| `#/events`, `#/events/<id>` | Events and the seat picker. Invite-only events need `?code=<invite code>` |
| `#/shop`, `#/shop/<id>` | Drops and products (fashion, art, music) |
| `#/collaborators`, `#/collaborators/<id>` | Designers, painters, musicians and writers |
| `#/journal`, `#/journal/<id>` | Articles, stories and poems |
| `#/cart` | Cart and checkout (pickup or delivery) |
| `#/admin` | Admin: events, floor-plan builder, collaborators, drops, products, posts, shop orders, door check-in |

## How publishing works

- **Events** have a `premiere_at` and an optional `takedown_at`. Before the premiere the home page shows a countdown teaser; after the takedown the event disappears from the site. Admins can also take an event down at once.
- **Invite-only events** are hidden from lists and need the invite code in the link.
- **Drops** go live at `release_at`; their products stay hidden until then.
- **Journal posts** publish at `publish_at`.
- **Shop stock** goes down only when a payment is confirmed, so an unpaid cart never blocks a limited piece.

## Seat-map ticketing

- Organisers draw each venue's floor plan in the admin (sections, rows of seats, stage and other shapes) and price by section or by seat.
- Picking a seat **holds** it for the event's hold time (10 minutes by default). Seats added later share the same timer.
- The database refuses a second hold or a second ticket for the same seat, even when two buyers click at the same moment.
- Tickets (with a one-time door code) are issued only when the provider confirms payment. A late payment for a seat that was resold is marked `needs_refund`.
- Door staff check tickets in from the admin's check-in tab; each code works once.

## Payments

No real payment provider is connected yet. The `fake` provider lets the whole flow run locally: checkout pages show "Simulate payment" buttons. A real provider (for example PayChangu for Airtel Money, TNM Mpamba and cards) plugs in behind `backend/payments.py`.

## Settings

| Variable | Default | Meaning |
| --- | --- | --- |
| `VYN_DATABASE_URL` | `sqlite:///./app.db` | Use PostgreSQL in production |
| `VYN_ADMIN_TOKEN` | `secret-admin-token` | Admin token; change it outside development |
| `VYN_PAYMENT_PROVIDER` | `fake` | Payment provider |
| `VYN_CORS_ORIGINS` | `http://localhost:5173` | Comma-separated frontend origins |

The frontend reads `VITE_API_BASE` (default `http://localhost:8000`).

## Tests

```powershell
pip install -r backend\requirements-dev.txt
python -m pytest backend\tests
```
