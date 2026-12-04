import { useEffect, useState } from 'react';
import FloorPlanBuilder from './FloorPlanBuilder';
import SeatPicker from './SeatPicker';
import './ticketing.css';

// Hash routes, so they work alongside the current site without a router:
//   #/events/12             buyer seat picker for event 12
//   #/admin/floor-plan/12   organiser floor-plan builder (event optional)
export function matchTicketingRoute(hash) {
  let m = hash.match(/^#\/events\/(\d+)/);
  if (m) return { page: 'picker', eventId: m[1] };
  m = hash.match(/^#\/admin\/floor-plan(?:\/(\d+))?/);
  if (m) return { page: 'builder', eventId: m[1] || '' };
  return null;
}

export function useHash() {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    const on = () => setHash(window.location.hash);
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return hash;
}

export default function TicketingRoutes({ route }) {
  if (route.page === 'picker') return <SeatPicker key={route.eventId} eventId={route.eventId} />;
  return <FloorPlanBuilder eventId={route.eventId} />;
}
