import { useEffect, useState } from 'react';

// Hash routing keeps the site deployable as static files: #/shop/12?x=y
export function parseHash(hash) {
  const [path, query = ''] = (hash.replace(/^#/, '') || '/').split('?');
  return { path: path || '/', params: Object.fromEntries(new URLSearchParams(query)) };
}

export function useRoute() {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    const on = () => { setHash(window.location.hash); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return parseHash(hash);
}

export function match(pattern, path) {
  const p = pattern.split('/'), a = path.split('/');
  if (p.length !== a.length) return null;
  const out = {};
  for (let i = 0; i < p.length; i += 1) {
    if (p[i].startsWith(':')) out[p[i].slice(1)] = decodeURIComponent(a[i]);
    else if (p[i] !== a[i]) return null;
  }
  return out;
}
