import { ChartColumn, House, PackagePlus, ReceiptText, ShoppingBasket, Store } from 'lucide-react';
import { createContext, lazy, Suspense, useCallback, useContext, useEffect, useState } from 'react';
import { Link, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { api } from './api.js';
import { ErrorNote, Field, ToastProvider } from './components/ui.jsx';
import AddItems from './pages/AddItems.jsx';
import AddSales from './pages/AddSales.jsx';
import Receipt from './pages/Receipt.jsx';
import Receipts from './pages/Receipts.jsx';
import ShopDetails from './pages/ShopDetails.jsx';

const Home = lazy(() => import('./pages/Home.jsx'));
const Report = lazy(() => import('./pages/Report.jsx'));

const ShopContext = createContext(null);
export const useShop = () => useContext(ShopContext);

const NAV = [
  ['/', 'Home', House],
  ['/items', 'Add items', PackagePlus],
  ['/sales/new', 'Add sales', ShoppingBasket],
  ['/receipts', 'Receipts', ReceiptText],
  ['/report', 'Monthly report', ChartColumn, 'Report'],
];

function Nav({ className }) {
  return (
    <nav className={className} aria-label="Main">
      {NAV.map(([to, text, Icon, short]) => (
        <NavLink key={to} to={to} end={to === '/'}>
          <Icon size={20} aria-hidden="true" />
          <span className={short ? 'long' : undefined}>{text}</span>
          {short && <span className="short">{short}</span>}
        </NavLink>
      ))}
    </nav>
  );
}

function Login({ onDone }) {
  const [passcode, setPasscode] = useState('');
  const [error, setError] = useState('');
  const submit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api('/login', { method: 'POST', body: { passcode } });
      onDone();
    } catch (err) {
      setError(err.message);
    }
  };
  return (
    <main className="login">
      <form className="panel" onSubmit={submit}>
        <img src="/icon.svg" alt="" width="64" height="64" />
        <h1>Hitesh’s Inventory Manager</h1>
        <Field label="Passcode" type="password" autoComplete="current-password" autoFocus required value={passcode} onChange={(e) => setPasscode(e.target.value)} />
        <ErrorNote>{error}</ErrorNote>
        <button className="button">Open</button>
      </form>
    </main>
  );
}

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
}

export default function App() {
  const [shop, setShop] = useState(null);
  const [session, setSession] = useState(null);
  const [error, setError] = useState('');

  const start = useCallback(async () => {
    setError('');
    try {
      const found = await api('/session');
      if (!found.locked) setShop(await api('/shop'));
      setSession(found);
    } catch (e) {
      setError(e.message);
    }
  }, []);
  useEffect(() => {
    start();
    const lock = () => setSession({ locked: true, hasPasscode: true });
    window.addEventListener('shop-locked', lock);
    return () => window.removeEventListener('shop-locked', lock);
  }, [start]);

  if (error) {
    return (
      <main className="login"><div className="panel">
        <h1>The shop did not open</h1><p>{error}</p>
        <button type="button" className="button" onClick={start}>Try again</button>
      </div></main>
    );
  }
  if (!session) return <p className="loading" role="status">Opening the shop…</p>;
  if (session.locked) return <Login onDone={start} />;

  return (
    <ShopContext.Provider value={{ shop, setShop, session, setSession }}>
      <ToastProvider>
        <ScrollToTop />
        <header className="topbar">
          <div className="topbar-in">
            <Link to="/" className="brand"><img src="/icon.svg" alt="" width="40" height="40" /><span>Hitesh’s Inventory Manager</span></Link>
            <Nav className="nav-top" />
            <NavLink to="/shop" className="shop-link" aria-label="Shop details" title="Shop details"><Store size={21} /></NavLink>
          </div>
        </header>
        {shop.sample && (
          <p className="sample-bar">These items and sales are made up, so you can try things out. <Link to="/shop">Clear them and start your own</Link></p>
        )}
        <main className="page">
          <Suspense fallback={<p className="loading" role="status">Loading…</p>}>
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/items" element={<AddItems />} />
              <Route path="/sales/new" element={<AddSales />} />
              <Route path="/receipts" element={<Receipts />} />
              <Route path="/receipts/:id" element={<Receipt />} />
              <Route path="/report" element={<Report />} />
              <Route path="/shop" element={<ShopDetails />} />
              <Route path="*" element={<div className="panel empty"><h1>There is no page here</h1><Link className="button" to="/">Go to home</Link></div>} />
            </Routes>
          </Suspense>
        </main>
        <Nav className="nav-bottom" />
      </ToastProvider>
    </ShopContext.Provider>
  );
}
