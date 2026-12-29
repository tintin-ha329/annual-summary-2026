import { createRoot } from 'react-dom/client';
import { App } from './App';
import { AppStoreProvider } from './state/AppStore';
import { UiProvider } from './state/UiProvider';
import './styles/index.css';

const container = document.getElementById('root');
if (!container) throw new Error('Root element not found');

createRoot(container).render(
  <UiProvider>
    <AppStoreProvider>
      <App />
    </AppStoreProvider>
  </UiProvider>,
);
