# VYN Prototype

This workspace contains a lightweight prototype for a promotional editorial site.

## Stack

- Backend: Python + FastAPI + SQLite
- Frontend: React + Vite + JavaScript

## Run Backend

1. Create a virtual environment
   ```powershell
   python -m venv .venv
   .\.venv\Scripts\Activate.ps1
   ```
2. Install dependencies
   ```powershell
   pip install -r backend\requirements.txt
   ```
3. Start the API
   ```powershell
   uvicorn backend.app:app --reload
   ```

## Run Frontend

1. From `frontend` folder
   ```powershell
   npm install
   npm run start
   ```

Alternatively:
   ```powershell
   npm run dev
   ```

## Notes

- Admin endpoints use `X-Admin-Token: secret-admin-token`
- Posts support `image` and `video`
- Polls support admin-defined voting options

## Seat-map ticketing

Organisers draw each venue's floor plan, buyers pick seats on it, and no seat can be sold twice.

- Organiser floor-plan builder: `http://localhost:5173/#/admin/floor-plan` (enter the admin token, create an event, add sections, rows of seats and shapes, save)
- Buyer seat picker: `http://localhost:5173/#/events/<event id>`

How it works:

- Picking a seat **holds** it for the event's hold time (10 minutes by default). Seats added later share the same timer. Holds that run out free the seat.
- The database refuses a second hold or a second ticket for the same seat, even when two buyers click at the same moment.
- Checkout creates an order and hands the buyer to the payment provider. Tickets (with a one-time door code) are issued only when the provider confirms payment. If a hold ran out and someone else bought the seat before a late payment arrived, the order is marked `needs_refund` instead of issuing a second ticket.
- Door staff check tickets in with `POST /admin/tickets/{code}/check-in`; each code works once.
- No real payment provider is connected yet. The `fake` provider lets the whole flow run locally: the seat picker shows "Simulate payment" buttons.

Settings (environment variables):

| Variable | Default | Meaning |
| --- | --- | --- |
| `VYN_DATABASE_URL` | `sqlite:///./app.db` | Use PostgreSQL in production |
| `VYN_ADMIN_TOKEN` | `secret-admin-token` | Admin API token; change it outside development |
| `VYN_PAYMENT_PROVIDER` | `fake` | Payment provider; a real one (e.g. PayChangu) plugs in later |

Run the backend tests from the repository root:

```powershell
pip install -r backend\requirements-dev.txt
python -m pytest backend\tests
```
