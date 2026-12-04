import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import TicketingRoutes, { matchTicketingRoute, useHash } from './ticketing/TicketingRoutes';
import './styles.css';

function Root() {
  const route = matchTicketingRoute(useHash());
  return route ? <TicketingRoutes route={route} /> : <App />;
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <Root />
  </React.StrictMode>
);
