import { useCart } from '../lib/cart';

export const NAV = [['#/events', 'Events'], ['#/shop', 'Shop'], ['#/collaborators', 'Collaborators'], ['#/journal', 'Journal']];

export function Menu({ path }) {
  const { count } = useCart();
  return (
    <nav aria-label="Main" className="menu">
      {NAV.map(([href, label]) => (
        <a key={href} href={href} aria-current={path.startsWith(href.slice(1)) ? 'page' : undefined}>{label}</a>
      ))}
      <a href="#/cart" aria-current={path === '/cart' ? 'page' : undefined} style={{ background: '#fff', color: '#344C4B', fontWeight: 600 }}>Cart · {count}</a>
    </nav>
  );
}

export function TopBar({ path }) {
  return (
    <header className="top">
      <a className="logo" href="#/" aria-label="VYN home">vyn</a>
      <Menu path={path} />
    </header>
  );
}

export function Footer() {
  return (
    <footer className="foot">
      <div><div className="logo" style={{ fontSize: 44 }}>vyn</div><p className="small" style={{ marginTop: 6 }}>Live shows, fashion, art and music from Malawi. See it here first.</p></div>
      <nav aria-label="Footer" className="row" style={{ alignItems: 'flex-start', gap: 48 }}>
        <div className="stack" style={{ gap: 8 }}><strong>Explore</strong>{NAV.map(([h, l]) => <a key={h} href={h}>{l}</a>)}</div>
        <div className="stack" style={{ gap: 8 }}><strong>Follow</strong><a href="https://instagram.com">Instagram</a><a href="https://tiktok.com">TikTok</a><a href="https://x.com">X</a></div>
      </nav>
    </footer>
  );
}

const PH = ['#8CBEBF', '#E5765C', '#344C4B', '#FFFFFF'];

// An image, or a coloured block while there isn't one yet.
export function Img({ src, alt, seed = 0, label }) {
  if (src) return <img src={src} alt={alt || ''} loading="lazy" />;
  const bg = PH[Math.abs(seed) % PH.length];
  return <div className="ph" style={{ background: bg, color: bg === '#344C4B' ? '#fff' : '#344C4B' }} role="img" aria-label={alt || label || 'Image coming soon'}>{label}</div>;
}

// Full-width background change along a curve, from the page ground to Spring.
export function CurveSplit({ top, flip = false }) {
  const d = flip
    ? 'M1400 80 C 1180 60, 1060 220, 1120 420 S 1000 760, 760 700 S 380 900, 0 860 L 0 1001 L 1400 1001 Z'
    : 'M0 120 C 260 260, 480 330, 720 230 S 1160 40, 1400 200 L 1400 401 L 0 401 Z';
  const h = flip ? 1000 : 400;
  return (
    <>
      <svg className="curve wipe" aria-hidden="true" viewBox={`0 0 1400 ${h}`} preserveAspectRatio="none" style={{ top, height: h }}>
        <path d={d} fill="#DFE0C3" />
      </svg>
      <div className="curve-fill" aria-hidden="true" style={{ top: top + h - 1 }} />
    </>
  );
}

export function Loading({ error }) {
  return error ? <p className="error" role="alert">{error}</p> : <p className="small" style={{ padding: '48px 0' }}>Loading…</p>;
}
