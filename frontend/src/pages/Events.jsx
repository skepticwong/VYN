import { formatDate } from '../api';
import { Footer, Img, Loading, TopBar } from '../components/Layout';
import useApi from '../lib/useApi';

export default function Events({ path }) {
  const { data, error, loading } = useApi('/events', { fallback: [] });
  return (
    <div className="wrap">
      <TopBar path={path} />
      <section className="section" style={{ paddingTop: 24 }}>
        <p className="eyebrow">Events</p>
        <h1 className="h-wide" style={{ margin: '12px 0 40px' }}>on now</h1>
        {loading || error ? <Loading error={error} /> : data.length === 0 ? (
          <p className="lead">Nothing is on sale right now. New shows premiere here first, so check back soon.</p>
        ) : (
          <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))' }}>
            {data.map((e) => (
              <a key={e.id} href={`#/events/${e.id}`} className="tile lift">
                <div className="img" style={{ aspectRatio: '4 / 3' }}><Img src={e.cover_url} alt={`${e.title} poster`} seed={e.id} />
                  <span className="pill tag">{e.kind === 'exclusive' ? 'Exclusive' : 'Live show'}</span></div>
                <span><strong style={{ fontSize: 20 }}>{e.title}</strong><br />{formatDate(e.starts_at)} · {e.venue_name}</span>
              </a>
            ))}
          </div>
        )}
      </section>
      <Footer />
    </div>
  );
}
