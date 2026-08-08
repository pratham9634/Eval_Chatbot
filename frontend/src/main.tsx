/**
 * @file main.tsx
 * @description Application entry point that mounts the React virtual DOM
 * onto the public HTML document root element, incorporating global styles.
 */

import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

// Initialize the React root node and render the App wrapper in strict verification mode
ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

