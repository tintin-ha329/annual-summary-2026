import { createRoot } from 'react-dom/client';
import { App } from './App';
import { UiProvider } from './state/UiProvider';
import './styles/index.css';

const container = document.getElementById('root');
if (!container) throw new Error('Root element not found');

createRoot(container).render(
  <UiProvider>
    <App />
  </UiProvider>,
);
