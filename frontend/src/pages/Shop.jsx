import { formatDate, mwk, parseUtc } from '../api';
import { Footer, Img, Loading, TopBar } from '../components/Layout';
import useApi from '../lib/useApi';
import useCountdown, { fmtCountdown } from '../lib/useCountdown';

const CATS = [['', 'All'], ['fashion', 'Fashion'], ['art', 'Art'], ['music', 'Music']];

export function ProductGrid({ items }) {
  return (
    <div className="grid">
      {items.map((p) => (
        <a key={p.id} href={`#/shop/${p.id}`} className="tile lift">
          <div className="img"><Img src={p.image_url} alt={p.title} seed={p.id} />
            {p.stock === 0 ? <span className="pill tag">Sold out</span> : p.edition_size ? <span className="pill tag">{p.stock} of {p.edition_size} left</span> : null}</div>
          <span>{p.title}{p.collaborator && <> · {p.collaborator.name}</>}<br /><strong>{mwk(p.price)}</strong></span>
        </a>
      ))}
    </div>
  );
}

export default function Shop({ path, params }) {
  const cat = params.category || '';
  const products = useApi(`/products${cat ? `?category=${cat}` : ''}`, { fallback: [] });
  const drops = useApi('/drops', { fallback: [] });
  const upcoming = drops.data.find((d) => parseUtc(d.release_at) > new Date());
  const countdown = useCountdown(upcoming ? parseUtc(upcoming.release_at).getTime() : null);
  return (
    <div className="wrap">
      <TopBar path={path} />
      <section className="section" style={{ paddingTop: 24 }}>
        <div className="row between" style={{ alignItems: 'flex-end', marginBottom: 32 }}>
          <div className="stack"><p className="eyebrow">Shop</p><h1 className="h-wide">the drops</h1></div>
          <nav className="chips" aria-label="Category">
            {CATS.map(([k, label]) => <a key={k} className="chip" href={k ? `#/shop?category=${k}` : '#/shop'} aria-current={cat === k ? 'page' : undefined}>{label}</a>)}
          </nav>
        </div>
        {upcoming && (
          <div className="band row between" style={{ marginBottom: 40, padding: '32px 40px' }}>
            <div className="stack" style={{ gap: 8 }}><p className="eyebrow" style={{ color: '#DFE0C3' }}>Next drop</p><h2 className="h2">{upcoming.name}</h2>
              <p style={{ color: '#DFE0C3' }}>{formatDate(parseUtc(upcoming.release_at))}</p></div>
            <span className="pill" role="timer">{fmtCountdown(countdown)}</span>
          </div>
        )}
        {products.loading || products.error ? <Loading error={products.error} /> : products.data.length ? <ProductGrid items={products.data} />
          : <p className="lead">Nothing here yet. The next drop is on its way.</p>}
      </section>
      <Footer />
    </div>
  );
}
