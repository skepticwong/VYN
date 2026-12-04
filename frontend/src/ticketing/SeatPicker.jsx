import { useCallback, useEffect, useMemo, useState } from 'react';
import { mwk, parseUtc, request } from './api';
import SeatMap from './SeatMap';

const STATUS_WORDS = { available: '', yours: ', selected', held: ', held by someone else', sold: ', sold', blocked: ', not for sale' };

function useCountdown(until) {
  const [, tick] = useState(0);
  useEffect(() => {
    if (!until) return undefined;
    const t = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [until]);
  if (!until) return null;
  const left = Math.max(0, Math.floor((until - Date.now()) / 1000));
  return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
}

export default function SeatPicker({ eventId }) {
  const tokenKey = `vyn-hold-${eventId}`;
  const [token, setToken] = useState(() => sessionStorage.getItem(tokenKey));
  const [map, setMap] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [buyer, setBuyer] = useState({ buyer_name: '', buyer_phone: '', buyer_email: '' });
  const [payment, setPayment] = useState(null);
  const [order, setOrder] = useState(null);

  const load = useCallback(async () => {
    try {
      setMap(await request(`/events/${eventId}/seat-map${token ? `?hold_token=${encodeURIComponent(token)}` : ''}`));
    } catch (e) { setError(e.message); }
  }, [eventId, token]);

  useEffect(() => { load(); const t = setInterval(load, 5000); return () => clearInterval(t); }, [load]);

  const mine = useMemo(() => (map ? map.seats.filter((s) => s.status === 'yours') : []), [map]);
  const until = map?.hold_expires_at ? parseUtc(map.hold_expires_at).getTime() : null;
  const countdown = useCountdown(until);
  const sectionName = useMemo(() => Object.fromEntries((map?.sections || []).map((s) => [s.key, s.name])), [map]);

  async function toggle(seat) {
    if (busy || payment) return;
    setError('');
    if (!['available', 'yours'].includes(seat.status)) return;
    setBusy(true);
    try {
      if (seat.status === 'yours') {
        await request(`/holds/${encodeURIComponent(token)}/seats/${seat.id}`, { method: 'DELETE' });
      } else {
        const hold = await request(`/events/${eventId}/holds`, { method: 'POST', body: { seat_ids: [seat.id], hold_token: token } });
        sessionStorage.setItem(tokenKey, hold.hold_token);
        setToken(hold.hold_token);
      }
    } catch (e) { setError(e.message); }
    setBusy(false);
    load();
  }

  async function checkout(e) {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      setPayment(await request(`/events/${eventId}/checkout`, { method: 'POST', body: { ...buyer, hold_token: token, buyer_email: buyer.buyer_email || null } }));
    } catch (err) { setError(err.message); }
    setBusy(false);
  }

  async function simulatePayment(paid) {
    setBusy(true);
    try {
      const result = await request(`/payments/fake/${payment.payment_ref}/complete?paid=${paid}`, { method: 'POST' });
      setOrder(result);
      sessionStorage.removeItem(tokenKey);
      setToken(null);
      setPayment(null);
    } catch (err) { setError(err.message); }
    setBusy(false);
  }

  if (!map) return <div className="tk"><div className="tk-wrap">{error ? <p className="tk-error">{error}</p> : 'Loading seats…'}</div></div>;

  const total = mine.reduce((sum, s) => sum + s.price, 0);
  return (
    <div className="tk">
      <div className="tk-wrap">
        <header className="tk-top">
          <a className="tk-logo" href="#/">vyn</a>
          <span className="tk-pill">{map.event.venue_name} · {new Date(map.event.starts_at).toLocaleString()}</span>
        </header>
        <h1 style={{ marginBottom: 24 }}>{map.event.title}</h1>
        <div className="tk-grid">
          <section className="tk-card tk-main" aria-label="Seat map">
            <div className="tk-row" style={{ justifyContent: 'space-between', marginBottom: 16 }}>
              <h2 style={{ margin: 0 }}>Pick your seats</h2>
              <div className="tk-legend">
                {map.sections.map((s) => <span key={s.key}><span className="tk-dot" style={{ background: s.color }} />{s.name} · {mwk(s.price)}</span>)}
                <span><span className="tk-dot" style={{ border: '1.5px dashed #8A9896' }} />Taken</span>
                <span><span className="tk-dot" style={{ background: '#344C4B' }} />Yours</span>
              </div>
            </div>
            <div style={{ overflowX: 'auto' }}>
              <div style={{ minWidth: 560 }}>
                <SeatMap {...map} onSeat={toggle}
                  seatLabel={(s) => `Row ${s.row} seat ${s.number}, ${sectionName[s.section]}, ${mwk(s.price)}${STATUS_WORDS[s.status]}`} />
              </div>
            </div>
          </section>

          <aside className="tk-side">
            <div className="tk-card tk-dark" aria-live="polite">
              <h2>Your seats</h2>
              {error && <p className="tk-error" role="alert">{error}</p>}
              {order ? (
                order.status === 'paid' ? (
                  <>
                    <p className="tk-muted">Paid. Your tickets are below; each code works once at the door.</p>
                    <ul className="tk-list">{order.tickets.map((t) => <li key={t.code}><span>Row {t.row}, seat {t.number}</span><code>{t.code}</code></li>)}</ul>
                  </>
                ) : <p className="tk-muted">Payment {order.status.replace('_', ' ')}. Your seats were released.</p>
              ) : mine.length === 0 ? (
                <p className="tk-muted">Tap a seat on the map. Up to {map.event.max_seats_per_order} per person.</p>
              ) : (
                <>
                  <p className="tk-pill" role="timer" style={{ justifyContent: 'space-between', display: 'flex' }}><span>Held for you</span><strong>{countdown}</strong></p>
                  <ul className="tk-list">{mine.map((s) => <li key={s.id}><span>Row {s.row}, seat {s.number} · {sectionName[s.section]}</span><span>{mwk(s.price)}</span></li>)}</ul>
                  <p style={{ display: 'flex', justifyContent: 'space-between', margin: '16px 0', fontSize: 18 }}><span>Total</span><strong>{mwk(total)}</strong></p>
                  {payment ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      <p className="tk-muted">Order #{payment.order_id} is waiting for payment. No payment provider is connected yet, so this test step stands in for it.</p>
                      <button type="button" className="tk-btn light" disabled={busy} onClick={() => simulatePayment(true)}>Simulate successful payment</button>
                      <button type="button" className="tk-btn ghost" style={{ color: '#fff', borderColor: '#fff' }} disabled={busy} onClick={() => simulatePayment(false)}>Simulate failed payment</button>
                    </div>
                  ) : (
                    <form onSubmit={checkout} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      <label>Full name<input required value={buyer.buyer_name} onChange={(e) => setBuyer({ ...buyer, buyer_name: e.target.value })} /></label>
                      <label>Phone (for SMS tickets)<input required type="tel" value={buyer.buyer_phone} onChange={(e) => setBuyer({ ...buyer, buyer_phone: e.target.value })} /></label>
                      <label>Email (optional)<input type="email" value={buyer.buyer_email} onChange={(e) => setBuyer({ ...buyer, buyer_email: e.target.value })} /></label>
                      <button className="tk-btn light" disabled={busy}>Continue to payment</button>
                    </form>
                  )}
                </>
              )}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
