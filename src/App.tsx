import { useEffect, useState } from 'react';
import { Landing } from './components/Landing';
import { Wizard } from './components/Wizard';
import { useAppStore } from './state/AppStore';

function readRoute(): 'landing' | 'create' {
  return window.location.hash.startsWith('#/create') ? 'create' : 'landing';
}

export function App() {
  const { ready } = useAppStore();
  const [route, setRoute] = useState<'landing' | 'create'>(() => readRoute());

  useEffect(() => {
    const onHashChange = () => setRoute(readRoute());
    window.addEventListener('hashchange', onHashChange);
    if (!window.location.hash) window.history.replaceState(null, '', '#/');
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [route]);

  if (!ready) {
    return (
      <div className="boot-screen" role="status">
        正在翻开你的草稿…
      </div>
    );
  }

  return route === 'create' ? <Wizard /> : <Landing />;
}
