import { useEffect, useRef, useState } from 'react';
import { mwk, request } from '../api';
import './ticketing.css';
import SeatMap from './SeatMap';

const EMPTY_PLAN = {
  width: 1000, height: 700,
  shapes: [{ kind: 'stage', x: 300, y: 20, w: 400, h: 60, label: 'STAGE' }],
  sections: [
    { key: 'vip', name: 'VIP', color: '#E5765C', price: 150000 },
    { key: 'gold', name: 'Gold', color: '#8CBEBF', price: 80000 },
    { key: 'gen', name: 'General', color: '#DFE0C3', price: 35000 },
  ],
  seats: [],
};
const TEMPLATES_KEY = 'vyn-floor-plan-templates';

// "A-D" -> A,B,C,D ; "A,B,F" -> A,B,F ; "AA-AC" is not supported, keep row names to one letter or list them.
export function expandRows(text) {
  return text.split(',').map((t) => t.trim()).filter(Boolean).flatMap((part) => {
    const m = part.match(/^([A-Za-z])\s*-\s*([A-Za-z])$/);
    if (!m) return [part.toUpperCase()];
    const [a, b] = [m[1].toUpperCase().charCodeAt(0), m[2].toUpperCase().charCodeAt(0)];
    const out = [];
    for (let c = Math.min(a, b); c <= Math.max(a, b); c += 1) out.push(String.fromCharCode(c));
    return out;
  });
}

export function generateRows({ section, rows, perRow, startX, startY, seatGap, rowGap, curve, aisleAfter, aisleGap }) {
  const seats = [];
  expandRows(rows).forEach((row, ri) => {
    const n = Number(perRow);
    for (let i = 0; i < n; i += 1) {
      const t = n > 1 ? i / (n - 1) : 0.5;
      const bow = Number(curve) * (4 * (t - 0.5) * (t - 0.5)); // 0 in the middle, `curve` at the ends
      const aisle = Number(aisleAfter) > 0 && i >= Number(aisleAfter) ? Number(aisleGap) : 0;
      seats.push({ row, number: i + 1, section, blocked: false,
        x: Math.round(Number(startX) + i * Number(seatGap) + aisle),
        y: Math.round(Number(startY) + ri * Number(rowGap) - bow) });
    }
  });
  return seats;
}

function fromSeatMap(m) {
  const price = Object.fromEntries(m.sections.map((s) => [s.key, s.price]));
  return {
    width: m.width, height: m.height, shapes: m.shapes, sections: m.sections,
    seats: m.seats.map((s) => ({ row: s.row, number: s.number, x: s.x, y: s.y, section: s.section,
      blocked: s.status === 'blocked', ...(s.price !== price[s.section] ? { price: s.price } : {}) })),
  };
}

export default function FloorPlanBuilder({ admin, eventId, eventTitle }) {
  const [plan, setPlan] = useState(EMPTY_PLAN);
  const [tool, setTool] = useState('move');
  const [msg, setMsg] = useState({ error: '', ok: '' });
  const [gen, setGen] = useState({ section: 'gen', rows: 'A-C', perRow: 14, startX: 220, startY: 140, seatGap: 32, rowGap: 34, curve: 0, aisleAfter: 7, aisleGap: 30 });
  const [shape, setShape] = useState({ kind: 'bar', x: 40, y: 600, w: 160, h: 60, label: 'BAR' });
  const [templates, setTemplates] = useState(() => JSON.parse(localStorage.getItem(TEMPLATES_KEY) || '{}'));
  const svgRef = useRef(null);
  const drag = useRef(null);

  const fail = (e) => setMsg({ error: e.message || String(e), ok: '' });
  const ok = (text) => setMsg({ error: '', ok: text });

  useEffect(() => {
    if (!eventId) return;
    request(`/admin/events/${eventId}/seat-map`, { admin }).then((m) => setPlan(m.seats.length ? fromSeatMap(m) : EMPTY_PLAN)).catch(fail);
  }, [eventId, admin]);

  async function save() {
    try {
      const body = { ...plan, width: Number(plan.width), height: Number(plan.height) };
      await request(`/admin/events/${eventId}/floor-plan`, { method: 'PUT', admin, body });
      ok(`Saved: ${plan.seats.length} seats.`);
    } catch (err) { fail(err); }
  }

  function addRows() {
    const added = generateRows(gen);
    const taken = new Set(plan.seats.map((s) => `${s.row}-${s.number}`));
    const clash = added.find((s) => taken.has(`${s.row}-${s.number}`));
    if (clash) return fail(new Error(`Row ${clash.row} seat ${clash.number} already exists. Use other row letters or delete those seats first.`));
    setPlan({ ...plan, seats: [...plan.seats, ...added] });
    ok(`Added ${added.length} seats.`);
  }

  const setSection = (i, field, value) => setPlan({ ...plan, sections: plan.sections.map((s, j) => (j === i ? { ...s, [field]: field === 'price' ? Number(value) : value } : s)) });

  function toSvg(e) {
    const pt = svgRef.current.createSVGPoint();
    pt.x = e.clientX; pt.y = e.clientY;
    return pt.matrixTransform(svgRef.current.getScreenCTM().inverse());
  }
  function startDrag(kind, index, e) {
    if (tool !== 'move') return;
    const p = toSvg(e);
    const item = kind === 'seat' ? plan.seats[index] : plan.shapes[index];
    drag.current = { kind, index, dx: p.x - item.x, dy: p.y - item.y };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  }
  function onMove(e) {
    if (!drag.current) return;
    const p = toSvg(e);
    const { kind, index, dx, dy } = drag.current;
    const key = kind === 'seat' ? 'seats' : 'shapes';
    setPlan((pl) => ({ ...pl, [key]: pl[key].map((it, j) => (j === index ? { ...it, x: Math.round(p.x - dx), y: Math.round(p.y - dy) } : it)) }));
  }
  function seatClick(seat) {
    const i = plan.seats.indexOf(seat);
    if (tool === 'block') setPlan({ ...plan, seats: plan.seats.map((s, j) => (j === i ? { ...s, blocked: !s.blocked } : s)) });
    if (tool === 'delete') setPlan({ ...plan, seats: plan.seats.filter((_, j) => j !== i) });
  }
  function shapeClick(i) {
    if (tool === 'delete') setPlan({ ...plan, shapes: plan.shapes.filter((_, j) => j !== i) });
  }

  function saveTemplate() {
    const name = window.prompt('Template name (for example the venue)');
    if (!name) return;
    const next = { ...templates, [name]: plan };
    localStorage.setItem(TEMPLATES_KEY, JSON.stringify(next));
    setTemplates(next);
    ok(`Saved template “${name}”.`);
  }

  const counts = plan.sections.map((s) => ({ ...s, n: plan.seats.filter((x) => x.section === s.key && !x.blocked).length }));
  const num = (obj, set, field) => ({ value: obj[field], onChange: (e) => set({ ...obj, [field]: e.target.value }) });

  return (
    <div className="tk">
      <div>
        <h2 style={{ marginBottom: 16 }}>Floor plan · {eventTitle}</h2>
        {msg.error && <p className="tk-error" role="alert" style={{ marginBottom: 16 }}>{msg.error}</p>}
        {msg.ok && <p className="tk-pill" role="status" style={{ marginBottom: 16 }}>{msg.ok}</p>}

        <div className="tk-grid">
          <section className="tk-card tk-main">
            <div className="tk-row" style={{ justifyContent: 'space-between', marginBottom: 16 }}>
              <div className="tk-tabs" role="toolbar" aria-label="Tool">
                {[['move', 'Move'], ['block', 'Block / unblock seat'], ['delete', 'Delete']].map(([k, label]) => (
                  <button key={k} type="button" className={`tk-btn ${tool === k ? 'on' : 'ghost'}`} aria-pressed={tool === k} onClick={() => setTool(k)}>{label}</button>
                ))}
              </div>
              <div className="tk-row">
                <label style={{ flex: '0 1 90px' }}>Width<input type="number" {...num(plan, setPlan, 'width')} /></label>
                <label style={{ flex: '0 1 90px' }}>Height<input type="number" {...num(plan, setPlan, 'height')} /></label>
              </div>
            </div>
            <div style={{ overflowX: 'auto' }}>
              <div style={{ minWidth: 560 }} onPointerMove={onMove} onPointerUp={() => { drag.current = null; }}>
                <SeatMap width={Number(plan.width)} height={Number(plan.height)} shapes={plan.shapes} sections={plan.sections} seats={plan.seats}
                  onSeat={seatClick}
                  svgProps={{ ref: svgRef }}
                  seatLabel={(s) => `Row ${s.row} seat ${s.number}${s.blocked ? ', blocked' : ''}`}
                  seatProps={(s, i) => ({ onPointerDown: (e) => startDrag('seat', i, e), style: { cursor: tool === 'move' ? 'grab' : 'pointer' } })}
                  shapeProps={(sh, i) => ({ onPointerDown: (e) => startDrag('shape', i, e), onClick: () => shapeClick(i), style: { cursor: tool === 'move' ? 'grab' : 'pointer' } })}>
                  {plan.seats.map((s, i) => (i === 0 || plan.seats[i - 1].row !== s.row ? (
                    <text key={`r${i}`} x={s.x - 24} y={s.y + 4} fontSize="12" textAnchor="end" fill="#344C4B" pointerEvents="none">{s.row}</text>
                  ) : null))}
                </SeatMap>
              </div>
            </div>
            <div className="tk-row" style={{ marginTop: 16, justifyContent: 'space-between' }}>
              <span className="tk-muted">{counts.map((c) => `${c.name}: ${c.n}`).join(' · ')} · {plan.seats.length} seats in total</span>
              <div className="tk-row">
                <select aria-label="Load a template" value="" onChange={(e) => e.target.value && setPlan(templates[e.target.value])}>
                  <option value="">Load template…</option>
                  {Object.keys(templates).map((t) => <option key={t}>{t}</option>)}
                </select>
                <button type="button" className="tk-btn ghost" onClick={saveTemplate}>Save as template</button>
                <button type="button" className="tk-btn" disabled={!eventId || !admin} onClick={save}>Save floor plan</button>
              </div>
            </div>
          </section>

          <aside className="tk-side">
            <div className="tk-card">
              <h2>Sections and prices</h2>
              {plan.sections.map((s, i) => (
                <div key={i} className="tk-row" style={{ marginBottom: 8 }}>
                  <label style={{ flex: '0 1 70px' }}>Key<input value={s.key} onChange={(e) => setSection(i, 'key', e.target.value)} /></label>
                  <label>Name<input value={s.name} onChange={(e) => setSection(i, 'name', e.target.value)} /></label>
                  <label style={{ flex: '0 0 56px' }}>Colour<input type="color" value={s.color} onChange={(e) => setSection(i, 'color', e.target.value)} style={{ padding: 2, height: 44 }} /></label>
                  <label>Price (MWK)<input type="number" min="0" value={s.price} onChange={(e) => setSection(i, 'price', e.target.value)} /></label>
                </div>
              ))}
              <button type="button" className="tk-btn ghost" onClick={() => setPlan({ ...plan, sections: [...plan.sections, { key: `s${plan.sections.length + 1}`, name: 'New section', color: '#8CBEBF', price: 0 }] })}>Add section</button>
            </div>

            <div className="tk-card">
              <h2>Add rows of seats</h2>
              <div className="tk-row">
                <label>Section<select {...num(gen, setGen, 'section')}>{plan.sections.map((s) => <option key={s.key} value={s.key}>{s.name} · {mwk(s.price)}</option>)}</select></label>
                <label>Rows (A-D or A,B,F)<input {...num(gen, setGen, 'rows')} /></label>
                <label>Seats per row<input type="number" min="1" {...num(gen, setGen, 'perRow')} /></label>
                <label>Start x<input type="number" {...num(gen, setGen, 'startX')} /></label>
                <label>Start y<input type="number" {...num(gen, setGen, 'startY')} /></label>
                <label>Seat spacing<input type="number" {...num(gen, setGen, 'seatGap')} /></label>
                <label>Row spacing<input type="number" {...num(gen, setGen, 'rowGap')} /></label>
                <label>Curve<input type="number" {...num(gen, setGen, 'curve')} /></label>
                <label>Aisle after seat<input type="number" min="0" {...num(gen, setGen, 'aisleAfter')} /></label>
                <label>Aisle width<input type="number" min="0" {...num(gen, setGen, 'aisleGap')} /></label>
              </div>
              <button type="button" className="tk-btn" style={{ marginTop: 12 }} onClick={addRows}>Add seats</button>
            </div>

            <div className="tk-card">
              <h2>Add a shape</h2>
              <div className="tk-row">
                <label>Kind<select {...num(shape, setShape, 'kind')}>{['stage', 'bar', 'table', 'entrance', 'wall', 'label'].map((k) => <option key={k}>{k}</option>)}</select></label>
                <label>Label<input {...num(shape, setShape, 'label')} /></label>
                <label>x<input type="number" {...num(shape, setShape, 'x')} /></label>
                <label>y<input type="number" {...num(shape, setShape, 'y')} /></label>
                <label>Width<input type="number" {...num(shape, setShape, 'w')} /></label>
                <label>Height<input type="number" {...num(shape, setShape, 'h')} /></label>
              </div>
              <button type="button" className="tk-btn ghost" style={{ marginTop: 12 }}
                onClick={() => setPlan({ ...plan, shapes: [...plan.shapes, { ...shape, x: +shape.x, y: +shape.y, w: +shape.w, h: +shape.h }] })}>Add shape</button>
              <p className="tk-muted" style={{ marginTop: 12 }}>Drag seats and shapes with Move. Seats around a table: add a table shape, then a short row with a curve.</p>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
