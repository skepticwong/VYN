import { useState } from 'react';
import { mwk, request } from '../api';
import { Footer, TopBar } from '../components/Layout';
import { useCart } from '../lib/cart';

export default function Cart({ path }) {
  const cart = useCart();
  const [buyer, setBuyer] = useState({ buyer_name: '', buyer_phone: '', buyer_email: '', delivery: 'pickup', address: '' });
  const [payment, setPayment] = useState(null);
  const [order, setOrder] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setBuyer({ ...buyer, [k]: e.target.value });

  async function checkout(e) {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      setPayment(await request('/shop/checkout', { method: 'POST', body: {
        ...buyer, buyer_email: buyer.buyer_email || null, address: buyer.delivery === 'delivery' ? buyer.address : null,
        items: cart.items.map(({ product_id, size, quantity }) => ({ product_id, size, quantity })) } }));
    } catch (err) { setError(err.message); }
    setBusy(false);
  }

  async function pay(paid) {
    setBusy(true);
    try {
      const o = await request(`/payments/fake/${payment.payment_ref}/complete?paid=${paid}`, { method: 'POST' });
      setOrder(o); setPayment(null);
      if (o.status === 'paid') cart.clear();
    } catch (err) { setError(err.message); }
    setBusy(false);
  }

  return (
    <div className="wrap">
      <TopBar path={path} />
      <h1 className="h-wide" style={{ margin: '24px 0 40px' }}>your cart</h1>
      {order ? (
        <div className="card stack" style={{ maxWidth: 640 }} role="status">
          <h2 className="h2">{order.status === 'paid' ? 'Thank you. Order confirmed.' : 'Payment did not go through.'}</h2>
          <p>{order.status === 'paid' ? `Order #${order.id}, ${mwk(order.amount)}. We'll be in touch on ${order.buyer_phone} about ${order.delivery === 'pickup' ? 'pickup' : 'delivery'}.`
            : order.status === 'needs_refund' ? 'Someone bought the last piece just before you. Your payment will be refunded.' : 'Nothing was charged. Your cart is still here.'}</p>
          <a className="btn" href="#/shop" style={{ alignSelf: 'flex-start' }}>Keep shopping</a>
        </div>
      ) : cart.items.length === 0 ? (
        <p className="lead" style={{ paddingBottom: 72 }}>Your cart is empty. <a href="#/shop">Browse the shop</a>.</p>
      ) : (
        <div className="row" style={{ alignItems: 'flex-start', gap: 24, paddingBottom: 72 }}>
          <section className="card" style={{ flex: '999 1 560px' }} aria-label="Items">
            <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
              {cart.items.map((i, idx) => (
                <li key={`${i.product_id}-${i.size}`} className="row between" style={{ padding: '16px 0', borderBottom: '1px solid #DFE0C3' }}>
                  <span><strong>{i.title}</strong>{i.size && ` · size ${i.size}`}<br /><span className="small">{mwk(i.price)} each</span></span>
                  <span className="row" style={{ gap: 8 }}>
                    <button type="button" className="chip" aria-label={`One less ${i.title}`} disabled={!!payment} onClick={() => cart.setQuantity(idx, i.quantity - 1)}>−</button>
                    <span aria-live="polite" style={{ minWidth: 24, textAlign: 'center' }}>{i.quantity}</span>
                    <button type="button" className="chip" aria-label={`One more ${i.title}`} disabled={!!payment} onClick={() => cart.setQuantity(idx, i.quantity + 1)}>+</button>
                    <strong style={{ minWidth: 120, textAlign: 'right' }}>{mwk(i.price * i.quantity)}</strong>
                  </span>
                </li>
              ))}
            </ul>
            <p className="row between" style={{ marginTop: 20, fontSize: 20 }}><span>Total</span><strong>{mwk(cart.total)}</strong></p>
          </section>
          <aside className="card dark stack" style={{ flex: '1 1 340px' }}>
            {error && <p className="error" role="alert">{error}</p>}
            {payment ? (
              <>
                <h2 className="h2" style={{ fontSize: 24 }}>Payment</h2>
                <p style={{ color: '#DFE0C3' }}>Order #{payment.order_id}, {mwk(payment.amount)}. No payment provider is connected yet, so this test step stands in for it.</p>
                <button type="button" className="btn light" disabled={busy} onClick={() => pay(true)}>Simulate successful payment</button>
                <button type="button" className="btn ghost" style={{ color: '#fff', borderColor: '#fff' }} disabled={busy} onClick={() => pay(false)}>Simulate failed payment</button>
              </>
            ) : (
              <form className="stack" onSubmit={checkout}>
                <h2 className="h2" style={{ fontSize: 24 }}>Checkout</h2>
                <label className="field">Full name<input required value={buyer.buyer_name} onChange={set('buyer_name')} /></label>
                <label className="field">Phone<input required type="tel" value={buyer.buyer_phone} onChange={set('buyer_phone')} /></label>
                <label className="field">Email (optional)<input type="email" value={buyer.buyer_email} onChange={set('buyer_email')} /></label>
                <fieldset style={{ border: 0, padding: 0, margin: 0 }} className="stack">
                  <legend className="small" style={{ fontWeight: 600, marginBottom: 8 }}>How do you want it?</legend>
                  <label className="check"><input type="radio" name="delivery" value="pickup" checked={buyer.delivery === 'pickup'} onChange={set('delivery')} /> Pick up</label>
                  <label className="check"><input type="radio" name="delivery" value="delivery" checked={buyer.delivery === 'delivery'} onChange={set('delivery')} /> Deliver to me</label>
                </fieldset>
                {buyer.delivery === 'delivery' && <label className="field">Delivery address<input required value={buyer.address} onChange={set('address')} /></label>}
                <button className="btn light" disabled={busy}>Continue to payment</button>
                <p className="small" style={{ color: '#DFE0C3' }}>Airtel Money, TNM Mpamba or card.</p>
              </form>
            )}
          </aside>
        </div>
      )}
      <Footer />
    </div>
  );
}
