import React from 'react';
import ReactDOM from 'react-dom/client';
import { match, useRoute } from './lib/router';
import Admin from './pages/Admin';
import Cart from './pages/Cart';
import Collaborators, { CollaboratorPage } from './pages/Collaborators';
import EventPage from './pages/EventPage';
import Events from './pages/Events';
import Home from './pages/Home';
import Journal, { PostPage } from './pages/Journal';
import ProductPage from './pages/ProductPage';
import Shop from './pages/Shop';
import './site.css';

const ROUTES = [
  ['/', Home], ['/events', Events], ['/events/:id', EventPage], ['/shop', Shop], ['/shop/:id', ProductPage],
  ['/collaborators', Collaborators], ['/collaborators/:id', CollaboratorPage], ['/journal', Journal], ['/journal/:id', PostPage],
  ['/cart', Cart], ['/admin', Admin],
];

function Site() {
  const { path, params } = useRoute();
  for (const [pattern, Page] of ROUTES) {
    const m = match(pattern, path);
    if (m) return <Page key={path} path={path} params={params} {...m} />;
  }
  return <Home path="/" params={{}} />;
}

ReactDOM.createRoot(document.getElementById('root')).render(<React.StrictMode><Site /></React.StrictMode>);
