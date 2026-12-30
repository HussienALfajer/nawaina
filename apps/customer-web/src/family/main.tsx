import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Family } from './Family.tsx';
import '@nawaina/web/look.css';
import './family.css';

const root = document.getElementById('root');
if (!root) throw new Error('index.html has no element with the id "root"');
const token = decodeURIComponent(location.pathname.split('/')[2] ?? '');
createRoot(root).render(
  <StrictMode>
    <Family token={token} />
  </StrictMode>,
);
