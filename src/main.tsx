import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';

// StrictMode is intentionally off: it double-mounts effects in development, which would
// open and close the realtime session and the Phaser game twice on every screen change.
const root = createRoot(document.getElementById('root')!);

if (import.meta.env.DEV && new URLSearchParams(window.location.search).has('preview')) {
  // Offline art sandbox; never part of production builds.
  void import('./dev/PreviewApp').then(({ PreviewApp }) => root.render(<PreviewApp />));
} else {
  root.render(<App />);
}
