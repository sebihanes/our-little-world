import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';

// StrictMode is intentionally off: it double-mounts effects in development, which would
// open and close the realtime session and the Phaser game twice on every screen change.
createRoot(document.getElementById('root')!).render(<App />);
