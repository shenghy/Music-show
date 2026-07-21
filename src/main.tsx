import React from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { failStartup, reportStartupStage } from './startup/startupProgress';
import './styles.css';

window.addEventListener('error', () => failStartup());
window.addEventListener('unhandledrejection', () => failStartup());
reportStartupStage('modules');

try {
  createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
} catch (error) {
  failStartup();
  throw error;
}
