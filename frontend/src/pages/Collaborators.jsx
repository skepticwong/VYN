import { Footer, Img, Loading, TopBar } from '../components/Layout';
import useApi from '../lib/useApi';
import { ProductGrid } from './Shop';

export default function Collaborators({ path }) {
  const { data, error, loading } = useApi('/collaborators', { fallback: [] });
  return (
    <div className="wrap">
      <TopBar path={path} />
      <section className="section" style={{ paddingTop: 24 }}>
        <p className="eyebrow">Who we make with</p>
        <h1 className="h-wide" style={{ margin: '12px 0 40px' }}>collaborators</h1>
        {loading || error ? <Loading error={error} /> : (
          <div className="grid">
            {data.map((c) => (
              <a key={c.id} href={`#/collaborators/${c.id}`} className="tile lift">
                <div className="img" style={{ borderRadius: '160px 160px 24px 24px', aspectRatio: '3 / 4' }}><Img src={c.image_url} alt={c.name} seed={c.id} /></div>
                <span><strong style={{ fontSize: 18 }}>{c.name}</strong><br />{c.discipline}</span>
              </a>
            ))}
          </div>
        )}
      </section>
      <Footer />
    </div>
  );
}

export function CollaboratorPage({ path, id }) {
  const { data: c, error, loading } = useApi(`/collaborators/${id}`);
  const work = useApi(`/products?collaborator_id=${id}`, { fallback: [] });
  if (loading || error) return <div className="wrap"><TopBar path={path} /><Loading error={error} /></div>;
  return (
    <div className="wrap">
      <TopBar path={path} />
      <section className="row" style={{ gap: 56, alignItems: 'flex-start', paddingBottom: 72 }}>
        <div style={{ flex: '1 1 380px', aspectRatio: '3 / 4', maxHeight: 560, borderRadius: '200px 200px 28px 28px', overflow: 'hidden' }}><Img src={c.image_url} alt={c.name} seed={c.id} /></div>
        <div className="stack" style={{ flex: '1 1 420px', gap: 20, paddingTop: 24 }}>
          <span className="pill spring" style={{ alignSelf: 'flex-start' }}>{c.discipline}</span>
          <h1 className="h-big" style={{ fontSize: 'clamp(40px, 5vw, 64px)' }}>{c.name}</h1>
          <p className="lead" style={{ whiteSpace: 'pre-line' }}>{c.bio}</p>
          {c.instagram && <a className="btn ghost" style={{ alignSelf: 'flex-start' }} href={`https://instagram.com/${c.instagram.replace(/^@/, '')}`}>Instagram</a>}
        </div>
      </section>
      {work.data.length > 0 && <section className="section" style={{ paddingTop: 0 }}><h2 className="h2" style={{ marginBottom: 28 }}>/ Their work with VYN</h2><ProductGrid items={work.data} /></section>}
      <Footer />
    </div>
  );
}
