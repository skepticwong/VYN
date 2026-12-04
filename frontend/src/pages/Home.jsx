import { formatDate, mwk, parseUtc } from '../api';
import { CurveSplit, Footer, Img, Menu } from '../components/Layout';
import useApi from '../lib/useApi';
import useCountdown, { fmtCountdown } from '../lib/useCountdown';

export function Hero({ path, children, art, cta }) {
  return (
    <section className="hero">
      <div className="notch"><a className="logo" href="#/" aria-label="VYN home">vyn</a></div>
      <div className="menu-wrap on-dark"><Menu path={path} /></div>
      {art && <div className="art">{art}</div>}
      <div className="copy">{children}</div>
      {cta && <div className="cta-notch">{cta}</div>}
    </section>
  );
}

function HeroArt({ src, alt }) {
  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <div style={{ position: 'absolute', right: '12%', top: 70, width: 'min(470px, 80%)', aspectRatio: 1, borderRadius: '50%', background: '#E5765C' }} />
      <div style={{ position: 'absolute', right: '18%', bottom: 84, width: 'min(380px, 70%)', height: '70%', borderRadius: '190px 190px 0 0', overflow: 'hidden', background: '#8CBEBF' }}>
        {src && <img src={src} alt={alt} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />}
      </div>
    </div>
  );
}

export default function Home({ path }) {
  const events = useApi('/events', { fallback: [] });
  const next = useApi('/premieres/next');
  const drops = useApi('/drops', { fallback: [] });
  const products = useApi('/products', { fallback: [] });
  const collabs = useApi('/collaborators', { fallback: [] });
  const posts = useApi('/posts', { fallback: [] });
  const live = events.data[0];
  const countdown = useCountdown(!live && next.data ? parseUtc(next.data.premiere_at).getTime() : null);
  const drop = drops.data.find((d) => parseUtc(d.release_at) <= new Date()) || drops.data[0];
  const dropItems = products.data.filter((p) => drop && p.drop_id === drop.id).slice(0, 2);
  const poem = posts.data.find((p) => p.kind === 'poem') || posts.data[0];

  return (
    <div className="wrap">
      <Hero path={path} art={<HeroArt src={live?.cover_url} alt={live ? `${live.title} poster` : ''} />}
        cta={live ? (<><a className="btn" href={`#/events/${live.id}`}>Get tickets →</a><a className="btn ghost" href="#/shop">Shop the drop</a></>)
          : (<><a className="btn" href="#/events">Events</a><a className="btn ghost" href="#/shop">Shop the drop</a></>)}>
        {live ? (
          <>
            <span className="pill rise" style={{ alignSelf: 'flex-start' }}>Premiering now · only on VYN</span>
            <h1 className="h-big rise d1">{live.title}</h1>
            <p className="lead rise d2" style={{ color: '#DFE0C3' }}>{formatDate(live.starts_at)} · {live.venue_name}. Here first, before it hits socials.</p>
          </>
        ) : next.data ? (
          <>
            <span className="pill rise" role="timer" style={{ alignSelf: 'flex-start' }}>Next premiere in {fmtCountdown(countdown)}</span>
            <h1 className="h-big rise d1">{next.data.teaser || 'Something is coming'}</h1>
            <p className="lead rise d2" style={{ color: '#DFE0C3' }}>It lands here first, {formatDate(parseUtc(next.data.premiere_at))}. Then everywhere else.</p>
          </>
        ) : (
          <>
            <span className="pill rise" style={{ alignSelf: 'flex-start' }}>Live shows · fashion · art · music</span>
            <h1 className="h-big rise d1">Made in Malawi. Seen here first.</h1>
          </>
        )}
      </Hero>

      <div style={{ position: 'relative' }}>
        <CurveSplit top={180} />
        <section className="row section" style={{ alignItems: 'flex-start', gap: 40 }}>
          <div style={{ flex: '1 1 420px' }} className="stack">
            <p className="eyebrow">{drop && parseUtc(drop.release_at) > new Date() ? `Dropping ${formatDate(parseUtc(drop.release_at))}` : 'The latest drop'}</p>
            <h2 className="h-wide">{drop ? drop.name : 'drops'}</h2>
            <p className="lead">{drop ? drop.story : 'Pieces made with designers, painters and musicians, released in limited drops.'}</p>
            <a className="btn ghost" href="#/shop" style={{ alignSelf: 'flex-start' }}>Shop now</a>
          </div>
          {dropItems.map((p, i) => (
            <a key={p.id} href={`#/shop/${p.id}`} className="tile lift" style={{ flex: '0 1 260px', marginTop: i ? 64 : 0 }}>
              <div className="img" style={{ aspectRatio: '4 / 3' }}><Img src={p.image_url} alt={p.title} seed={p.id} /><span className="pill tag">{p.category}</span></div>
              <span>{p.title}{p.collaborator && ` by ${p.collaborator.name}`}<br /><strong>{mwk(p.price)}</strong></span>
            </a>
          ))}
        </section>

        {collabs.data.length > 0 && (
          <section className="row section" style={{ gap: 48 }}>
            <div className="lift" style={{ flex: '1 1 520px', height: 440, borderRadius: 36, overflow: 'hidden' }}>
              <Img src={collabs.data[0].image_url} alt={collabs.data[0].name} seed={2} />
            </div>
            <div className="stack" style={{ flex: '1 1 360px', gap: 22 }}>
              <p className="eyebrow">Collaborators</p>
              <h2 className="h2" style={{ fontWeight: 600 }}>Designers, painters, musicians and poets, made with VYN.</h2>
              {collabs.data.slice(0, 4).map((c, i) => (
                <a key={c.id} className="list-pill" href={`#/collaborators/${c.id}`}>
                  <span className="row" style={{ gap: 12 }}><span className="avatar"><Img src={c.image_url} seed={i % 3} /></span><span><strong>{c.name}</strong> · {c.discipline}</span></span>
                  <span aria-hidden="true" style={{ width: 40, height: 40, borderRadius: '50%', border: '1px solid #344C4B', display: 'grid', placeItems: 'center' }}>→</span>
                </a>
              ))}
            </div>
          </section>
        )}

        {products.data.length > 0 && (
          <section className="section" style={{ paddingTop: 24 }}>
            <div className="row between" style={{ marginBottom: 28 }}><h2 className="h2">Hot right now</h2><a href="#/shop" style={{ fontWeight: 600 }}>See all pieces →</a></div>
            <div className="grid">
              {products.data.slice(0, 4).map((p) => (
                <a key={p.id} href={`#/shop/${p.id}`} className="tile lift"><div className="img"><Img src={p.image_url} alt={p.title} seed={p.id} /></div><span>{p.title}<br /><strong>{mwk(p.price)}</strong></span></a>
              ))}
            </div>
          </section>
        )}

        {poem && (
          <section className="row section" style={{ gap: 48 }}>
            <div className="stack" style={{ flex: '1 1 380px' }}>
              <p className="eyebrow">From the Journal</p>
              <h2 className="h-wide" style={{ fontSize: 'clamp(36px, 4vw, 56px)' }}>{poem.title}</h2>
              <p className="lead">{poem.excerpt || `A ${poem.kind} by ${poem.author}.`}</p>
              <a className="btn" href={`#/journal/${poem.id}`} style={{ alignSelf: 'flex-start' }}>Read it</a>
            </div>
            <blockquote style={{ flex: '1 1 420px', margin: 0, background: '#344C4B', color: '#DFE0C3', borderRadius: 24, padding: 48, fontSize: 22, lineHeight: 1.6, whiteSpace: 'pre-line', fontWeight: 300, fontStyle: 'italic' }}>
              {poem.body.split('\n').slice(0, 4).join('\n')}
            </blockquote>
          </section>
        )}

        <section className="band row between" style={{ gap: 32 }}>
          <div className="stack" style={{ maxWidth: 560 }}>
            <h2 className="h2">Be the first to <span style={{ color: '#E5765C' }}>know</span></h2>
            <p style={{ color: '#DFE0C3' }}>Premieres land on this site before anywhere else. Follow VYN to hear when the next one is coming.</p>
          </div>
          <a className="btn light" href="https://instagram.com">Follow on Instagram</a>
        </section>
        <Footer />
      </div>
    </div>
  );
}
