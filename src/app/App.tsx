import { actions, useStore, type UIState } from './state/store';
import { useDerived } from './state/derived';
import { Dashboard } from './views/Dashboard';
import { Transactions } from './views/Transactions';
import { Goals } from './views/Goals';
import { Timeline } from './views/Timeline';
import { Coach } from './views/Coach';
import { Review } from './views/Review';
import { Import } from './views/Import';
import { Categories } from './views/Categories';

const NAV: Array<{ id: UIState['view']; label: string; icon: string }> = [
  { id: 'dashboard', label: 'Dashboard', icon: '◧' },
  { id: 'coach', label: 'Coach', icon: '✦' },
  { id: 'goals', label: 'Goals', icon: '◎' },
  { id: 'timeline', label: 'Cash Flow', icon: '∿' },
  { id: 'transactions', label: 'Transactions', icon: '☰' },
  { id: 'review', label: 'Monthly Review', icon: '▤' },
  { id: 'categories', label: 'Categories', icon: '⊞' },
  { id: 'import', label: 'Import', icon: '⇪' },
];

export function App() {
  const { ui } = useStore();
  const d = useDerived();

  const view = (() => {
    switch (ui.view) {
      case 'dashboard': return <Dashboard d={d} />;
      case 'transactions': return <Transactions d={d} />;
      case 'goals': return <Goals d={d} />;
      case 'timeline': return <Timeline d={d} />;
      case 'coach': return <Coach d={d} />;
      case 'review': return <Review d={d} />;
      case 'categories': return <Categories d={d} />;
      case 'import': return <Import d={d} />;
    }
  })();

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">Finance<span>OS</span></div>
        {NAV.map((item) => (
          <button
            key={item.id}
            className={`nav-item ${ui.view === item.id ? 'active' : ''}`}
            onClick={() => actions.navigate(item.id)}
          >
            <span className="icon">{item.icon}</span>
            {item.label}
          </button>
        ))}
        <div style={{ marginTop: 'auto', fontSize: 11.5, color: 'var(--ink-3)', padding: '0 12px' }}>
          All data stays on this device.
        </div>
      </aside>

      <main className="main" key={ui.view}>
        {view}
      </main>

      <nav className="tabbar">
        {NAV.slice(0, 5).map((item) => (
          <button
            key={item.id}
            className={ui.view === item.id ? 'active' : ''}
            onClick={() => actions.navigate(item.id)}
            aria-label={item.label}
          >
            {item.icon}
          </button>
        ))}
      </nav>
    </div>
  );
}
