import Header from './Header';
import Footer from './Footer';
import './Layout.css';

export default function Layout({ children, onLogout }) {
  return (
    <div className="layout">
      <Header onLogout={onLogout} />
      <main className="layout__main" style={{ marginTop: 'var(--header-h)' }}>
        {children}
      </main>
      <Footer />
    </div>
  );
}