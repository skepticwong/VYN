import { formatDate } from '../api';
import { Footer, Img, Loading, Menu } from '../components/Layout';
import useApi from '../lib/useApi';
import SeatPicker from '../ticketing/SeatPicker';

export default function EventPage({ path, id, params }) {
  const code = params.code || '';
  const { data: e, error, loading } = useApi(`/events/${id}${code ? `?code=${encodeURIComponent(code)}` : ''}`);
  if (loading || error) {
    return <div className="wrap"><header className="top"><a className="logo" href="#/">vyn</a><Menu path={path} /></header>
      {error ? <p className="lead" style={{ padding: '48px 0' }}>This event isn't available. It may not have premiered yet, may have been taken down, or needs an invite link.</p> : <Loading />}</div>;
  }
  return (
    <div className="wrap">
      <section className="hero" style={{ minHeight: 440 }}>
        <div className="notch"><a className="logo" href="#/">vyn</a></div>
        <div className="menu-wrap on-dark"><Menu path={path} /></div>
        <div className="art" style={{ width: '46%', borderRadius: '36px 0 0 36px', overflow: 'hidden' }}><Img src={e.cover_url} alt={`${e.title} poster`} seed={1} /></div>
        <div className="copy" style={{ bottom: 48 }}>
          <span className="pill rise" style={{ alignSelf: 'flex-start' }}>{e.access === 'invite' ? 'By invitation' : 'Premiere · on sale now'}</span>
          <h1 className="h-big rise d1" style={{ fontSize: 'clamp(40px, 5vw, 72px)' }}>{e.title}</h1>
          <p className="rise d2" style={{ color: '#DFE0C3', fontSize: 17 }}>{formatDate(e.starts_at)} · {e.venue_name}{e.lineup && ` · with ${e.lineup}`}</p>
        </div>
      </section>
      {e.description && <p className="lead" style={{ margin: '40px 0 8px', whiteSpace: 'pre-line' }}>{e.description}</p>}
      <div style={{ paddingTop: 32 }}><SeatPicker eventId={id} code={code} /></div>
      <Footer />
    </div>
  );
}
