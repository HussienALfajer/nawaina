import '@nawaina/web/look.css';
import { Soon } from '@nawaina/web';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

// The page itself does not exist yet.
createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <Soon />
  </StrictMode>,
);
