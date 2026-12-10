import { useEffect } from 'react';
import { init, useStore } from './lib/store';
import { useRoute } from './router';
import Home from './screens/Home';
import Study from './screens/Study';
import Triage from './screens/Triage';
import Browse from './screens/Browse';
import WordDetail from './screens/WordDetail';
import Stats from './screens/Stats';
import Settings from './screens/Settings';

export default function App() {
  const ready = useStore((s) => s.ready);
  const route = useRoute();
  useEffect(() => { init(); }, []);
  useEffect(() => { window.scrollTo(0, 0); }, [route]);

  if (!ready) return <div className="flex h-full items-center justify-center text-slate-500">Loading…</div>;

  const word = /^\/word\/(.+)$/.exec(route);
  if (word) return <WordDetail key={word[1]} id={decodeURIComponent(word[1])} />;
  switch (route) {
    case '/study': return <Study />;
    case '/sort': return <Triage />;
    case '/browse': return <Browse />;
    case '/stats': return <Stats />;
    case '/settings': return <Settings />;
    default: return <Home />;
  }
}
