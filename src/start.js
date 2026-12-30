import React from 'react';
import ReactDOM from 'react-dom/client';
import { Provider } from 'react-redux';
import { store } from './store/store';
import App from './App';
import ErrorBoundary from './components/ErrorBoundary';
import { watchErrors } from './utils/appErrors';
import startOffline from './utils/offlineStart';

watchErrors();
startOffline();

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
