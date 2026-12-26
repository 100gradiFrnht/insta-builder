import React from 'react';
import ReactDOM from 'react-dom/client';
// Before App: drawing asks for these fonts as soon as its code loads
import './fonts.css';
import './index.css';
import App from './App.jsx';

const start = () => ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
// The editor connects itself to the test hook when it renders, so the hook has to be there first
if (import.meta.env.DEV) import('./testHook').then(start);
else start();
