import { render, screen } from '@testing-library/react';
import App from './App';

jest.mock('react-router-dom', () => ({
  BrowserRouter: ({ children }) => <div data-testid="router-shell">{children}</div>,
  Routes: () => <div data-testid="routes" />,
  Route: () => null,
  Navigate: () => null,
  Link: () => null,
  NavLink: () => null,
  useNavigate: () => jest.fn(),
  useLocation: () => ({ pathname: '/' }),
}), { virtual: true });

test('renders the application router shell', () => {
  render(<App />);
  expect(screen.getByTestId('router-shell')).toBeInTheDocument();
  expect(screen.getByTestId('routes')).toBeInTheDocument();
});
