import { ConnectionCheck } from '@nawaina/web';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@nawaina/web/look.css';

const root = document.getElementById('root');
if (!root) throw new Error('index.html has no element with the id "root"');
createRoot(root).render(
  <StrictMode>
    <ConnectionCheck app="customer-web" />
  </StrictMode>,
);
