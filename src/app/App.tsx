import { useEffect, useState } from 'react';
import { Icon } from './components/icons';
import { actions, useStore, type UIState } from './state/store';
import { useDerived } from './state/derived';
import { Overview } from './views/Dashboard';
import { Transactions } from './views/Transactions';
import { Goals } from './views/Goals';
import { Timeline } from './views/Timeline';
import { Insights } from './views/Coach';
import { Review } from './views/Review';
import { Import } from './views/Import';
import { Categories } from './views/Categories';

const NAV: Array<{ id: UIState['view']; label: string }> = [
  { id: 'dashboard', label: 'Overview' },
  { id: 'goals', label: 'Goals' },
  { id: 'coach', label: 'Insights' },
  { id: 'timeline', label: 'Timeline' },
  { id: 'transactions', label: 'Transactions' },
];

const MORE: Array<{ id: UIState['view']; label: string; icon: string }> = [
  { id: 'review', label: 'Monthly Review', icon: 'file' },
  { id: 'categories', label: 'Categories', icon: 'grid' },
  { id: 'import', label: 'Import & Data', icon: 'upload' },
];

export function App() {
  const { ui } = useStore();
  const d = useDerived();
  const [moreOpen, setMoreOpen] = useState(false);
  const [fabOpen, setFabOpen] = useState(false);

  useEffect(() => {
    setMoreOpen(false);
    setFabOpen(false);
    window.scrollTo({ top: 0 });
  }, [ui.view]);

  const view = (() => {
    switch (ui.view) {
      case 'dashboard': return <Overview d={d} />;
      case 'transactions': return <Transactions d={d} />;
      case 'goals': return <Goals d={d} />;
      case 'timeline': return <Timeline d={d} />;
      case 'coach': return <Insights d={d} />;
      case 'review': return <Review d={d} />;
      case 'categories': return <Categories d={d} />;
      case 'import': return <Import d={d} />;
    }
  })();

  return (
    <>
      <header className="topbar">
        <div className="wordmark">Finance<span className="dot">OS</span></div>
        <nav className="nav-pill glass-bar">
          {NAV.map((item) => (
            <button
              key={item.id}
              className={ui.view === item.id ? 'active' : ''}
              onClick={() => actions.navigate(item.id)}
            >
              {item.label}
            </button>
          ))}
        </nav>
        <div style={{ position: 'relative' }}>
          <button className="orb glass-bar" aria-label="More" onClick={() => setMoreOpen((o) => !o)}>
            <Icon name="dots" size={20} strokeWidth={2.4} style={{ verticalAlign: 'middle' }} />
          </button>
          {moreOpen && (
            <div className="menu-sheet">
              {MORE.map((item) => (
                <button key={item.id} onClick={() => actions.navigate(item.id)}>
                  <Icon name={item.icon} size={17} className="faint" />
                  {item.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </header>

      <main className="frame" key={ui.view}>
        {view}
      </main>

      {fabOpen && (
        <div className="fab-menu">
          <button onClick={() => actions.navigate('goals', 'create-goal')} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Icon name="target" size={16} className="faint" />New goal
          </button>
          <button onClick={() => actions.navigate('import')} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Icon name="upload" size={16} className="faint" />Import statements
          </button>
        </div>
      )}
      <button className="fab" aria-label="Quick actions" onClick={() => setFabOpen((o) => !o)}>
        <Icon name={fabOpen ? 'x' : 'plus'} size={24} strokeWidth={1.8} style={{ verticalAlign: 'middle' }} />
      </button>
    </>
  );
}
