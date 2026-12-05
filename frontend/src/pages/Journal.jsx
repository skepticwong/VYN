import { formatDate } from '../api';
import { CurveSplit, Footer, Img, Loading, TopBar } from '../components/Layout';
import useApi from '../lib/useApi';

const KINDS = [['', 'All'], ['article', 'Articles'], ['poem', 'Poems'], ['story', 'Stories']];

export default function Journal({ path, params }) {
  const kind = params.kind || '';
  const { data, error, loading } = useApi(`/posts${kind ? `?kind=${kind}` : ''}`, { fallback: [] });
  return (
    <div className="wrap">
      <TopBar path={path} />
      <section className="section" style={{ paddingTop: 24 }}>
        <div className="row between" style={{ alignItems: 'flex-end', marginBottom: 40 }}>
          <div className="stack"><p className="eyebrow">Journal</p><h1 className="h-wide">words</h1></div>
          <nav className="chips" aria-label="Kind">{KINDS.map(([k, l]) => <a key={k} className="chip" href={k ? `#/journal?kind=${k}` : '#/journal'} aria-current={kind === k ? 'page' : undefined}>{l}</a>)}</nav>
        </div>
        {loading || error ? <Loading error={error} /> : data.length === 0 ? <p className="lead">Nothing published yet.</p> : (
          <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))' }}>
            {data.map((p) => (
              <a key={p.id} href={`#/journal/${p.id}`} className="tile lift">
                <div className="img" style={{ aspectRatio: '4 / 3' }}><Img src={p.cover_url} alt="" seed={p.id + 1} /><span className="pill tag">{p.kind}</span></div>
                <span><strong style={{ fontSize: 19 }}>{p.title}</strong><br />{p.author} · {formatDate(p.publish_at, { day: 'numeric', month: 'short', year: 'numeric' })}</span>
              </a>
            ))}
          </div>
        )}
      </section>
      <Footer />
    </div>
  );
}

export function PostPage({ path, id }) {
  const { data: p, error, loading } = useApi(`/posts/${id}`);
  const more = useApi('/posts', { fallback: [] });
  if (loading || error) return <div className="wrap"><TopBar path={path} /><Loading error={error} /></div>;
  const lines = p.body.split('\n');
  return (
    <div className="wrap">
      <TopBar path={path} />
      <CurveSplit top={120} flip />
      <section style={{ height: 360, borderRadius: 36, background: '#344C4B', position: 'relative', overflow: 'hidden' }}>
        <div style={{ position: 'absolute', right: 64, top: 48, width: 300, height: 300, borderRadius: '50%', overflow: 'hidden', background: '#8CBEBF' }}>{p.cover_url && <Img src={p.cover_url} alt="" />}</div>
        <div className="stack" style={{ position: 'absolute', left: 48, right: 48, bottom: 48, color: '#fff', maxWidth: 640 }}>
          <span className="pill" style={{ alignSelf: 'flex-start' }}>Journal · {p.kind}</span>
          <h1 className="h-wide">{p.title}</h1>
        </div>
      </section>
      <div className="row" style={{ alignItems: 'flex-start', gap: 64, padding: '56px 0' }}>
        <article style={{ flex: '999 1 560px', maxWidth: 720 }}>
          <p style={{ marginBottom: 40 }}><strong>{p.author}</strong> · {formatDate(p.publish_at, { day: 'numeric', month: 'long', year: 'numeric' })}</p>
          {p.kind === 'poem' ? (
            <div style={{ fontStyle: 'italic', fontWeight: 300, fontSize: 'clamp(22px, 2.3vw, 30px)', lineHeight: 1.75 }}>
              {lines.map((l, i) => <p key={i} className="poem-line" style={{ animationDelay: `${0.3 + i * 0.5}s`, minHeight: '1em' }}>{l}</p>)}
            </div>
          ) : (
            <div style={{ fontSize: 19, lineHeight: 1.8 }}>{p.body.split(/\n\s*\n/).map((para, i) => <p key={i} style={{ marginBottom: 20, whiteSpace: 'pre-line' }}>{para}</p>)}</div>
          )}
        </article>
        <aside className="stack" style={{ flex: '1 1 280px', gap: 14 }} aria-label="Keep reading">
          <p className="eyebrow">Keep reading</p>
          {more.data.filter((x) => x.id !== p.id).slice(0, 3).map((x) => (
            <a key={x.id} href={`#/journal/${x.id}`} className="lift" style={{ display: 'flex', gap: 14, alignItems: 'center', background: '#fff', borderRadius: 20, padding: 10, textDecoration: 'none' }}>
              <span style={{ width: 72, height: 72, borderRadius: 14, overflow: 'hidden', flex: 'none' }}><Img src={x.cover_url} seed={x.id} /></span>
              <span><strong>{x.title}</strong><br /><span className="small">{x.kind} · {x.author}</span></span>
            </a>
          ))}
        </aside>
      </div>
      <Footer />
    </div>
  );
}
