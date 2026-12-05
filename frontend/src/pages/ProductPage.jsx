import { useState } from 'react';
import { mwk } from '../api';
import { Footer, Img, Loading, TopBar } from '../components/Layout';
import { useCart } from '../lib/cart';
import useApi from '../lib/useApi';
import { ProductGrid } from './Shop';

export default function ProductPage({ path, id }) {
  const { data: p, error, loading } = useApi(`/products/${id}`);
  const more = useApi(p?.drop_id ? `/products?drop_id=${p.drop_id}` : null, { fallback: [] });
  const cart = useCart();
  const [size, setSize] = useState('');
  const [added, setAdded] = useState(false);
  if (loading || error) return <div className="wrap"><TopBar path={path} /><Loading error={error && 'This piece is not available.'} /></div>;
  const needsSize = p.sizes.length > 0;
  const soldOut = p.stock === 0;
  const add = () => { cart.add(p, needsSize ? size : null); setAdded(true); };
  return (
    <div className="wrap">
      <TopBar path={path} />
      <nav aria-label="Breadcrumb" className="small" style={{ marginBottom: 24 }}><a href="#/shop">Shop</a> / <a href={`#/shop?category=${p.category}`}>{p.category}</a>{p.drop && <> / {p.drop.name}</>}</nav>
      <section className="row" style={{ alignItems: 'flex-start', gap: 56, paddingBottom: 72 }}>
        <div style={{ flex: '1 1 520px', height: 640, borderRadius: 28, overflow: 'hidden' }}><Img src={p.image_url} alt={p.title} seed={p.id} label="Photo coming soon" /></div>
        <div className="stack" style={{ flex: '1 1 380px', gap: 22, paddingTop: 24 }}>
          {p.edition_size && <span className="pill spring rise" style={{ alignSelf: 'flex-start', fontSize: 12, letterSpacing: 1 }}>ONLY {p.edition_size} MADE · {p.stock} LEFT</span>}
          <h1 className="rise d1" style={{ fontWeight: 500, fontSize: 'clamp(32px, 3.4vw, 44px)', lineHeight: 1.1 }}>{p.title}</h1>
          {p.collaborator && <p>by <a href={`#/collaborators/${p.collaborator.id}`} style={{ fontWeight: 600 }}>{p.collaborator.name}</a>{p.drop && ` for ${p.drop.name}`}</p>}
          <strong style={{ fontSize: 24, fontWeight: 600 }}>{mwk(p.price)}</strong>
          {p.description && <p style={{ lineHeight: 1.7, whiteSpace: 'pre-line' }}>{p.description}</p>}
          {p.details && <p className="small">{p.details}</p>}
          {p.preview_url && <audio controls src={p.preview_url} style={{ width: '100%' }}><track kind="captions" /></audio>}
          {needsSize && (
            <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
              <legend className="small" style={{ marginBottom: 10 }}>Size</legend>
              <div className="chips">{p.sizes.map((s) => <button key={s} type="button" className="chip" aria-pressed={size === s} onClick={() => { setSize(s); setAdded(false); }}>{s}</button>)}</div>
            </fieldset>
          )}
          <button type="button" className="btn square" style={{ minHeight: 56, background: added ? '#B5452F' : undefined, borderColor: added ? '#B5452F' : undefined }}
            disabled={soldOut || (needsSize && !size)} onClick={add}>
            {soldOut ? 'Sold out' : added ? 'Added to cart' : needsSize && !size ? 'Pick a size' : 'Add to cart'}
          </button>
          {added && <a href="#/cart" style={{ fontWeight: 600 }}>Go to cart →</a>}
          <p className="small">Pay with Airtel Money, TNM Mpamba or card. Pick up or have it delivered.</p>
        </div>
      </section>
      {more.data.filter((x) => x.id !== p.id).length > 0 && (
        <section className="section" style={{ paddingTop: 0 }}><h2 className="h2" style={{ marginBottom: 28 }}>/ More from this drop</h2><ProductGrid items={more.data.filter((x) => x.id !== p.id).slice(0, 4)} /></section>
      )}
      <Footer />
    </div>
  );
}
