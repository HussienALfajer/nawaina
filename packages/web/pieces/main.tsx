import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../src/look.css';
import './pieces.css';
import { Pieces } from './Pieces.tsx';

const root = document.getElementById('root');
if (!root) throw new Error('vite.ts writes this page without an element with the id "root"');
createRoot(root).render(
  <StrictMode>
    <Pieces />
  </StrictMode>,
);
