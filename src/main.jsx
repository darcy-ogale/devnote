import React from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import '@fontsource-variable/geist-mono';
import './styles.css';
import App from './App.jsx';
import { StoreProvider } from './store.jsx';
import { finishReturn } from './lib/api.js';

// An emailed link, or a visit to Google or GitHub, comes back with a one-time code. That is finished
// first, and the address then says what the login screen should show.
finishReturn(location.search).catch(() => '?auth=link').then((next) => {
  if (next !== null) history.replaceState(null, '', location.pathname + next + location.hash);
  createRoot(document.getElementById('root')).render(<StoreProvider><App /></StoreProvider>);
});

// Makes the built app installable. Left out during development, where a service worker gets in the way.
if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {});
