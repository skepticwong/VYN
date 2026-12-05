// Draws a floor plan: fixed shapes plus one circle per seat. Shared by the buyer's
// seat picker and the organiser's builder.
export const SEAT_R = 10;

const SHAPE_FILL = { stage: '#344C4B', bar: '#8CBEBF', table: '#DFE0C3', wall: '#344C4B', entrance: '#E5765C', label: 'none' };

export function seatFill(seat, sectionColor) {
  if (seat.status === 'yours') return '#344C4B';
  if (seat.status === 'sold' || seat.status === 'held' || seat.status === 'blocked' || seat.blocked) return '#FFFFFF';
  return sectionColor || '#DFE0C3';
}

export default function SeatMap({ width, height, shapes = [], sections = [], seats = [], onSeat, seatLabel, seatProps, shapeProps, svgProps, children }) {
  const colors = Object.fromEntries(sections.map((s) => [s.key, s.color]));
  return (
    <svg className="tk-map" viewBox={`0 0 ${width} ${height}`} role="group" aria-label="Seat map" {...svgProps}>
      <rect x="0" y="0" width={width} height={height} fill="#FFFFFF" />
      {shapes.map((sh, i) => (
        <g key={`sh${i}`} {...(shapeProps ? shapeProps(sh, i) : {})}>
          {sh.kind !== 'label' && (
            <rect x={sh.x} y={sh.y} width={Math.max(sh.w, 4)} height={Math.max(sh.h, 4)} rx={sh.kind === 'table' ? Math.min(sh.w, sh.h) / 2 : 10}
              fill={SHAPE_FILL[sh.kind]} />
          )}
          {sh.label && (
            <text x={sh.x + sh.w / 2} y={sh.y + sh.h / 2 + 5} textAnchor="middle" fontSize="14" letterSpacing="3"
              fill={sh.kind === 'stage' || sh.kind === 'wall' ? '#FFFFFF' : '#344C4B'}>{sh.label}</text>
          )}
        </g>
      ))}
      {seats.map((seat, i) => {
        const unavailable = ['sold', 'held', 'blocked'].includes(seat.status) || seat.blocked;
        return (
          <circle key={seat.id ?? `s${i}`} className="tk-seat" cx={seat.x} cy={seat.y} r={SEAT_R}
            fill={seatFill(seat, colors[seat.section])}
            stroke={unavailable ? '#8A9896' : seat.status === 'yours' ? '#344C4B' : 'none'}
            strokeWidth={unavailable ? 1.5 : 0} strokeDasharray={unavailable ? '3 2' : undefined}
            role="button" tabIndex={0} aria-label={seatLabel ? seatLabel(seat) : `Row ${seat.row} seat ${seat.number}`}
            aria-disabled={onSeat ? undefined : 'true'}
            onClick={onSeat ? () => onSeat(seat) : undefined}
            onKeyDown={onSeat ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSeat(seat); } } : undefined}
            {...(seatProps ? seatProps(seat, i) : {})} />
        );
      })}
      {children}
    </svg>
  );
}
