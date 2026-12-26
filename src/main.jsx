import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import TabletApp from './components/TabletApp.jsx';
import './index.css';

const isTabletRoute =
  typeof window !== 'undefined' &&
  (window.location.pathname.startsWith('/tab') ||
    new URLSearchParams(window.location.search).get('mode') === 'tab');

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    {isTabletRoute ? <TabletApp /> : <App />}
  </React.StrictMode>
);
