import { useCallback, useEffect, useState } from 'react';
import { admin, adminToken, formatDate, localInputToUtc, mwk, request, utcToLocalInput } from '../api';
import FloorPlanBuilder from '../ticketing/FloorPlanBuilder';

const TABS = [['overview', 'Overview'], ['events', 'Events'], ['collaborators', 'Collaborators'], ['drops', 'Drops'], ['products', 'Products'],
  ['posts', 'Journal'], ['orders', 'Shop orders'], ['checkin', 'Door check-in']];

function useAdminList(path) {
  const [state, setState] = useState({ items: [], error: '' });
  const load = useCallback(() => admin(path).then((items) => setState({ items, error: '' })).catch((e) => setState({ items: [], error: e.message })), [path]);
  useEffect(() => { load(); }, [load]);
  return { ...state, reload: load };
}

// ---- generic form for one record ------------------------------------------------
function toForm(fields, rec) {
  return Object.fromEntries(fields.map((f) => {
    const v = rec?.[f.key];
    if (f.type === 'datetime') return [f.key, utcToLocalInput(v)];
    if (f.type === 'list') return [f.key, (v || []).join(', ')];
    if (f.type === 'checkbox') return [f.key, v ?? f.default ?? false];
    return [f.key, v ?? f.default ?? ''];
  }));
}
function fromForm(fields, form) {
  return Object.fromEntries(fields.map((f) => {
    const v = form[f.key];
    if (f.type === 'datetime') return [f.key, localInputToUtc(v)];
    if (f.type === 'number') return [f.key, v === '' ? null : Number(v)];
    if (f.type === 'ref') return [f.key, v === '' ? null : Number(v)];
    if (f.type === 'list') return [f.key, String(v).split(',').map((x) => x.trim()).filter(Boolean)];
    if (f.type === 'checkbox') return [f.key, !!v];
    return [f.key, v === '' && f.nullable ? null : v];
  }));
}

function RecordForm({ fields, record, onSave, onCancel, refs = {} }) {
  const [form, setForm] = useState(() => toForm(fields, record));
  const [error, setError] = useState('');
  const submit = async (e) => {
    e.preventDefault();
    try { await onSave(fromForm(fields, form)); } catch (err) { setError(err.message); }
  };
  return (
    <form onSubmit={submit} className="card stack" style={{ marginBottom: 24 }}>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="row" style={{ alignItems: 'flex-end' }}>
        {fields.map((f) => {
          const common = { value: form[f.key], onChange: (e) => setForm({ ...form, [f.key]: f.type === 'checkbox' ? e.target.checked : e.target.value }) };
          let input;
          if (f.type === 'textarea') input = <textarea {...common} />;
          else if (f.type === 'select') input = <select {...common}>{f.options.map((o) => <option key={o} value={o}>{o}</option>)}</select>;
          else if (f.type === 'ref') input = <select {...common}><option value="">None</option>{(refs[f.ref] || []).map((r) => <option key={r.id} value={r.id}>{r.name || r.title}</option>)}</select>;
          else if (f.type === 'checkbox') return <label key={f.key} className="check" style={{ flex: '1 1 160px' }}><input type="checkbox" checked={!!form[f.key]} onChange={common.onChange} /> {f.label}</label>;
          else input = <input type={f.type === 'datetime' ? 'datetime-local' : f.type === 'number' ? 'number' : 'text'} required={f.required} {...common} />;
          return <label key={f.key} className="field" style={f.wide ? { flexBasis: '100%' } : undefined}>{f.label}{f.hint && <span className="small" style={{ fontWeight: 400 }}>{f.hint}</span>}{input}</label>;
        })}
      </div>
      <div className="row"><button className="btn">Save</button><button type="button" className="btn ghost" onClick={onCancel}>Cancel</button></div>
    </form>
  );
}

function Crud({ path, noun, fields, columns, refs, actions }) {
  const list = useAdminList(`/admin/${path}`);
  const [editing, setEditing] = useState(null); // null | 'new' | record
  const save = async (body) => {
    if (editing === 'new') await admin(`/admin/${path}`, { method: 'POST', body });
    else await admin(`/admin/${path}/${editing.id}`, { method: 'PUT', body });
    setEditing(null); list.reload();
  };
  const remove = async (rec) => {
    if (!window.confirm(`Delete this ${noun}?`)) return;
    await admin(`/admin/${path}/${rec.id}`, { method: 'DELETE' }); list.reload();
  };
  return (
    <div className="stack">
      <div className="row between"><h2 className="h2">{noun[0].toUpperCase() + noun.slice(1)}s</h2>{!editing && <button type="button" className="btn" onClick={() => setEditing('new')}>Add {noun}</button>}</div>
      {list.error && <p className="error">{list.error}</p>}
      {editing && <RecordForm key={editing.id || 'new'} fields={fields} record={editing === 'new' ? null : editing} refs={refs} onSave={save} onCancel={() => setEditing(null)} />}
      <div className="card" style={{ overflowX: 'auto', padding: 12 }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
          <thead><tr>{columns.map(([label]) => <th key={label} style={{ textAlign: 'left', padding: 10 }}>{label}</th>)}<th /></tr></thead>
          <tbody>
            {list.items.map((rec) => (
              <tr key={rec.id} style={{ borderTop: '1px solid #DFE0C3' }}>
                {columns.map(([label, fn]) => <td key={label} style={{ padding: 10 }}>{fn(rec)}</td>)}
                <td style={{ padding: 10, whiteSpace: 'nowrap' }}>
                  <div className="row" style={{ gap: 6, justifyContent: 'flex-end' }}>
                    {actions && actions(rec, list.reload)}
                    <button type="button" className="chip" onClick={() => setEditing(rec)}>Edit</button>
                    {path !== 'events' && <button type="button" className="chip" onClick={() => remove(rec)}>Delete</button>}
                  </div>
                </td>
              </tr>
            ))}
            {list.items.length === 0 && <tr><td colSpan={columns.length + 1} style={{ padding: 16 }}>Nothing yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const when = (s) => (s ? formatDate(s) : '—');
const STATUS_WORDS = { draft: 'Draft', scheduled: 'Scheduled', live: 'Live', taken_down: 'Taken down' };

const EVENT_FIELDS = [
  { key: 'title', label: 'Title', required: true }, { key: 'venue_name', label: 'Venue', required: true },
  { key: 'starts_at', label: 'Show starts', type: 'datetime', required: true },
  { key: 'kind', label: 'Kind', type: 'select', options: ['show', 'exclusive'], default: 'show' },
  { key: 'access', label: 'Access', type: 'select', options: ['open', 'invite'], default: 'open' },
  { key: 'invite_code', label: 'Invite code', hint: 'Invite-only events', nullable: true },
  { key: 'premiere_at', label: 'Premiere (goes live)', type: 'datetime', hint: 'Empty = draft' },
  { key: 'takedown_at', label: 'Take down', type: 'datetime', hint: 'Empty = stays up' },
  { key: 'teaser', label: 'Home-page teaser before premiere' },
  { key: 'lineup', label: 'Lineup' }, { key: 'cover_url', label: 'Poster image URL', nullable: true },
  { key: 'max_seats_per_order', label: 'Max seats per buyer', type: 'number', default: 6 },
  { key: 'hold_minutes', label: 'Seat hold (minutes)', type: 'number', default: 10 },
  { key: 'description', label: 'Description', type: 'textarea', wide: true },
];

function EventsTab({ onFloorPlan }) {
  return (
    <Crud path="events" noun="event" fields={EVENT_FIELDS}
      columns={[['Event', (e) => <><strong>{e.title}</strong><br />{e.venue_name} · {when(e.starts_at)}</>],
        ['Status', (e) => <>{STATUS_WORDS[e.status]}{e.access === 'invite' && ' · invite-only'}<br /><span className="small">Premiere {when(e.premiere_at)}</span></>],
        ['Sold', (e) => `${e.sold} / ${e.capacity}`], ['Revenue', (e) => mwk(e.revenue)]]}
      actions={(e, reload) => (
        <>
          <button type="button" className="chip" onClick={() => onFloorPlan(e)}>Floor plan</button>
          {e.status === 'live' && <a className="chip" href={`#/events/${e.id}${e.access === 'invite' ? `?code=${encodeURIComponent(e.invite_code || '')}` : ''}`}>Open</a>}
          {e.status === 'live' && <button type="button" className="chip" onClick={async () => { await admin(`/admin/events/${e.id}/take-down`, { method: 'POST' }); reload(); }}>Take down</button>}
        </>
      )} />
  );
}

function Overview() {
  const events = useAdminList('/admin/events');
  const products = useAdminList('/admin/products');
  const orders = useAdminList('/admin/shop-orders');
  const upcoming = events.items.filter((e) => e.status === 'scheduled' || e.status === 'live');
  return (
    <div className="stack" style={{ gap: 24 }}>
      <div className="grid">
        <div className="card"><p className="eyebrow">Live and upcoming events</p><p className="h2">{upcoming.length}</p></div>
        <div className="card"><p className="eyebrow">Tickets sold</p><p className="h2">{events.items.reduce((n, e) => n + e.sold, 0)}</p></div>
        <div className="card"><p className="eyebrow">Ticket revenue</p><p className="h2">{mwk(events.items.reduce((n, e) => n + e.revenue, 0))}</p></div>
        <div className="card"><p className="eyebrow">Orders to fulfil</p><p className="h2">{orders.items.filter((o) => o.status === 'paid').length}</p></div>
      </div>
      <div className="card stack"><h2 className="h2" style={{ fontSize: 22 }}>What's next</h2>
        {upcoming.length === 0 ? <p>No events scheduled.</p> : upcoming.map((e) => <p key={e.id}><strong>{e.title}</strong> · {STATUS_WORDS[e.status]} · premiere {when(e.premiere_at)} · {e.sold}/{e.capacity} sold</p>)}
      </div>
      <div className="card stack"><h2 className="h2" style={{ fontSize: 22 }}>Low stock</h2>
        {products.items.filter((p) => p.active && p.stock <= 2).map((p) => <p key={p.id}>{p.title}: {p.stock} left</p>)}
        {products.items.filter((p) => p.active && p.stock <= 2).length === 0 && <p>Nothing running low.</p>}
      </div>
    </div>
  );
}

function Orders() {
  const list = useAdminList('/admin/shop-orders');
  const mark = async (o, status) => { await admin(`/admin/shop-orders/${o.id}`, { method: 'PUT', body: { status } }); list.reload(); };
  return (
    <div className="stack">
      <h2 className="h2">Shop orders</h2>
      {list.items.length === 0 && <p>No paid orders yet.</p>}
      {list.items.map((o) => (
        <div key={o.id} className="card row between">
          <div><strong>#{o.id} · {o.buyer_name} · {o.buyer_phone}</strong><br />
            {o.items.map((i) => `${i.quantity} × ${i.title}${i.size ? ` (${i.size})` : ''}`).join(', ')}<br />
            <span className="small">{mwk(o.amount)} · {o.delivery === 'delivery' ? `Deliver to ${o.address}` : 'Pickup'} · {when(o.created_at)}</span></div>
          <div className="row"><span className="pill spring">{o.status.replace('_', ' ')}</span>
            {o.status === 'paid' && <button type="button" className="btn" onClick={() => mark(o, 'fulfilled')}>Mark fulfilled</button>}</div>
        </div>
      ))}
    </div>
  );
}

function CheckIn() {
  const [code, setCode] = useState('');
  const [result, setResult] = useState(null);
  const submit = async (e) => {
    e.preventDefault();
    try {
      const r = await admin(`/admin/tickets/${encodeURIComponent(code.trim())}/check-in`, { method: 'POST' });
      setResult({ ok: true, text: `Welcome in. ${r.event_title}: row ${r.row}, seat ${r.number} (${r.section}).` });
    } catch (err) { setResult({ ok: false, text: err.message }); }
    setCode('');
  };
  return (
    <form className="card stack" style={{ maxWidth: 560 }} onSubmit={submit}>
      <h2 className="h2">Door check-in</h2>
      <label className="field">Ticket code<input autoFocus value={code} onChange={(e) => setCode(e.target.value)} required /></label>
      <button className="btn">Check in</button>
      {result && <p className={result.ok ? 'ok' : 'error'} role="status" style={{ fontSize: 18 }}>{result.text}</p>}
      <p className="small">Each code works once. Scanning QR codes with the phone camera comes with SMS tickets.</p>
    </form>
  );
}

function Login({ onDone }) {
  const [token, setToken] = useState('');
  const [error, setError] = useState('');
  const submit = async (e) => {
    e.preventDefault();
    try { await request('/admin/events', { admin: token }); sessionStorage.setItem('vyn-admin', token); onDone(); } catch { setError('That token is not right.'); }
  };
  return (
    <form className="card stack" style={{ maxWidth: 420, margin: '80px auto' }} onSubmit={submit}>
      <div className="logo">vyn</div><h1 className="h2">Admin</h1>
      {error && <p className="error" role="alert">{error}</p>}
      <label className="field">Admin token<input type="password" value={token} onChange={(e) => setToken(e.target.value)} required /></label>
      <button className="btn">Sign in</button>
    </form>
  );
}

export default function Admin({ params }) {
  const [authed, setAuthed] = useState(!!adminToken());
  if (!authed) return <div className="wrap"><Login onDone={() => setAuthed(true)} /></div>;
  return <AdminApp params={params} onSignOut={() => { sessionStorage.removeItem('vyn-admin'); setAuthed(false); }} />;
}

function AdminApp({ params, onSignOut }) {
  const [floorPlan, setFloorPlan] = useState(null);
  const collabs = useAdminList('/admin/collaborators');
  const drops = useAdminList('/admin/drops');
  const tab = params.tab || 'overview';
  const refs = { collaborators: collabs.items, drops: drops.items };
  return (
    <div className="wrap" style={{ paddingBottom: 72 }}>
      <header className="top"><a className="logo" href="#/">vyn</a><span className="pill">Admin</span></header>
      <nav className="chips" aria-label="Admin sections" style={{ marginBottom: 32 }}>
        {TABS.map(([k, l]) => <a key={k} className="chip" href={`#/admin?tab=${k}`} aria-current={tab === k ? 'page' : undefined} onClick={() => setFloorPlan(null)}>{l}</a>)}
        <button type="button" className="chip" onClick={onSignOut}>Sign out</button>
      </nav>
      {tab === 'overview' && <Overview />}
      {tab === 'events' && (floorPlan
        ? <div className="stack"><button type="button" className="chip" style={{ alignSelf: 'flex-start' }} onClick={() => setFloorPlan(null)}>← Back to events</button>
            <FloorPlanBuilder admin={adminToken()} eventId={floorPlan.id} eventTitle={floorPlan.title} /></div>
        : <EventsTab onFloorPlan={setFloorPlan} />)}
      {tab === 'collaborators' && <Crud path="collaborators" noun="collaborator" refs={refs}
        fields={[{ key: 'name', label: 'Name', required: true }, { key: 'discipline', label: 'Discipline', type: 'select', options: ['fashion', 'art', 'music', 'writing', 'other'], default: 'fashion' },
          { key: 'instagram', label: 'Instagram handle', nullable: true }, { key: 'image_url', label: 'Portrait image URL', nullable: true }, { key: 'bio', label: 'Bio', type: 'textarea', wide: true }]}
        columns={[['Name', (c) => <strong>{c.name}</strong>], ['Discipline', (c) => c.discipline]]} />}
      {tab === 'drops' && <Crud path="drops" noun="drop" refs={refs}
        fields={[{ key: 'name', label: 'Name', required: true }, { key: 'release_at', label: 'Release', type: 'datetime', required: true },
          { key: 'collaborator_id', label: 'Collaborator', type: 'ref', ref: 'collaborators' }, { key: 'cover_url', label: 'Cover image URL', nullable: true },
          { key: 'story', label: 'Story', type: 'textarea', wide: true }]}
        columns={[['Drop', (d) => <strong>{d.name}</strong>], ['Release', (d) => when(d.release_at)]]} />}
      {tab === 'products' && <Crud path="products" noun="product" refs={refs}
        fields={[{ key: 'title', label: 'Title', required: true }, { key: 'category', label: 'Category', type: 'select', options: ['fashion', 'art', 'music'], default: 'fashion' },
          { key: 'price', label: 'Price (MWK)', type: 'number', required: true }, { key: 'stock', label: 'Stock', type: 'number', default: 1 },
          { key: 'edition_size', label: 'Edition size', type: 'number', hint: '"Only N made"' }, { key: 'sizes', label: 'Sizes', type: 'list', hint: 'Fashion, e.g. S, M, L' },
          { key: 'drop_id', label: 'Drop', type: 'ref', ref: 'drops' }, { key: 'collaborator_id', label: 'Collaborator', type: 'ref', ref: 'collaborators' },
          { key: 'image_url', label: 'Image URL', nullable: true }, { key: 'preview_url', label: 'Audio preview URL (music)', nullable: true },
          { key: 'details', label: 'Details', hint: 'Fabric, medium and size, format' }, { key: 'active', label: 'On sale', type: 'checkbox', default: true },
          { key: 'description', label: 'Description', type: 'textarea', wide: true }]}
        columns={[['Product', (p) => <><strong>{p.title}</strong><br />{p.category}</>], ['Price', (p) => mwk(p.price)], ['Stock', (p) => p.stock], ['On sale', (p) => (p.active ? 'Yes' : 'No')]]} />}
      {tab === 'posts' && <Crud path="posts" noun="post"
        fields={[{ key: 'title', label: 'Title', required: true }, { key: 'kind', label: 'Kind', type: 'select', options: ['article', 'poem', 'story'], default: 'article' },
          { key: 'author', label: 'Author', required: true }, { key: 'publish_at', label: 'Publish', type: 'datetime', hint: 'Empty = draft' },
          { key: 'cover_url', label: 'Cover image URL', nullable: true }, { key: 'excerpt', label: 'Excerpt', wide: true },
          { key: 'body', label: 'Body (for poems, one line per line)', type: 'textarea', wide: true }]}
        columns={[['Post', (p) => <><strong>{p.title}</strong><br />{p.kind} · {p.author}</>], ['Publish', (p) => when(p.publish_at)]]} />}
      {tab === 'orders' && <Orders />}
      {tab === 'checkin' && <CheckIn />}
    </div>
  );
}
