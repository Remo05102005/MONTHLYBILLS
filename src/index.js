import React from 'react';
import ReactDOM from 'react-dom/client';
import { Provider } from 'react-redux';
import { store } from './store/store';
import App from './App';
import ErrorBoundary from './components/ErrorBoundary';
import { watchErrors } from './utils/appErrors';
import reportWebVitals from './reportWebVitals';
import startOffline from './utils/offlineStart';

// Capacitor initialization
const initializeCapacitor = async () => {
  try {
    // Check if running in Capacitor
    if (window.Capacitor) {
      console.log('Running in Capacitor environment');

      // Initialize Capacitor plugins
      const { Capacitor } = await import('@capacitor/core');
      console.log('Capacitor initialized:', Capacitor.getPlatform());

      // Initialize PWA elements for Capacitor
      if (Capacitor.getPlatform() !== 'web') {
        try {
          const { defineCustomElements } = await import('@ionic/pwa-elements/loader');
          defineCustomElements(window);
        } catch (e) {
          console.warn('PWA elements not available:', e);
        }
      }

      return true;
    }
  } catch (error) {
    console.warn('Capacitor initialization failed:', error);
  }
  return false;
};

// Initialize environment-specific features
const initializeEnvironment = async () => {
  const isCapacitor = await initializeCapacitor();

  // Capacitor brings its own files.
  if (!isCapacitor) startOffline();
};

// Initialize the app
initializeEnvironment().then(() => {
  console.log('Environment initialization complete');
});

watchErrors();

// public/index.html loads the font without holding up the page. It is used once it is here.
const font = document.querySelector('link[rel="stylesheet"][media="print"]');
const showFont = () => { font.media = 'all'; };
if (font?.sheet) showFont();
else font?.addEventListener('load', showFont);

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <React.StrictMode>
    <ErrorBoundary>
      <Provider store={store}>
        <App />
      </Provider>
    </ErrorBoundary>
  </React.StrictMode>
);

reportWebVitals();
