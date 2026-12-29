import { useEffect, useState } from 'react';
import { Landing } from './components/Landing';
import { Wizard } from './components/Wizard';
import { SharedPage } from './components/SharedPage';
import { AppStoreProvider, useAppStore } from './state/AppStore';

export function App() {
  const [route, setRoute] = useState(() => window.location.hash);

  useEffect(() => {
    const onHashChange = () => setRoute(window.location.hash);
    window.addEventListener('hashchange', onHashChange);
    if (!window.location.hash) window.history.replaceState(null, '', '#/');
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [route]);

  if (route.startsWith('#/s/')) return <SharedPage key={route} id={route.slice(4)} />;
  return <AppStoreProvider><PrivateApp create={route.startsWith('#/create')} /></AppStoreProvider>;
}

function PrivateApp({ create }: { create: boolean }) {
  const { ready } = useAppStore();
  if (!ready) {
    return (
      <div className="boot-screen" role="status">
        正在翻开你的草稿…
      </div>
    );
  }

  return create ? <Wizard /> : <Landing />;
}
