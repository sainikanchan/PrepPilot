import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import './styles.css';

import ErrorBoundary from './components/ErrorBoundary';
import { AuthProvider } from './context/AuthContext';
import Shell, { Protected } from './components/Shell';
import { IndexRoute } from './pages/Landing';
import Login from './pages/Login';
import Signup from './pages/Signup';
import Dashboard from './pages/Dashboard';
import { Setup } from './pages/Setup';
import Interview from './pages/Interview';
import { Report } from './pages/Report';
import { Profile } from './pages/Profile';
import Forgot from './pages/Forgot';
import ResetPassword from './pages/ResetPassword';
import Practice from './pages/Practice';
import Privacy from './pages/Privacy';
import NotFound from './pages/NotFound';

function App() {

  return (
    <AuthProvider>

      <Routes>

        {/* Public routes */}

        <Route
          path="/login"
          element={<Login />}
        />

        <Route
          path="/signup"
          element={<Signup />}
        />

        <Route
          path="/forgot-password"
          element={<Forgot />}
        />

        <Route
          path="/reset-password"
          element={<ResetPassword />}
        />


        {/* Protected routes */}

        <Route element={<Protected />}>

          <Route element={<Shell />}>

            <Route
              path="/dashboard"
              element={<Dashboard />}
            />

            <Route
              path="/interview-setup"
              element={<Setup />}
            />

            <Route
              path="/interview"
              element={<Interview />}
            />

            <Route
              path="/report"
              element={<Report />}
            />

            <Route
              path="/practice"
              element={<Practice />}
            />

            <Route
              path="/privacy"
              element={<Privacy />}
            />

            <Route
              path="/profile"
              element={<Profile />}
            />

          </Route>

        </Route>


        {/* Default */}

        <Route
          path="/"
          element={<IndexRoute />}
        />


        {/* 404 */}

        <Route
          path="*"
          element={<NotFound />}
        />

      </Routes>

    </AuthProvider>
  );
}


createRoot(
  document.getElementById('root')
).render(
  <ErrorBoundary>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </ErrorBoundary>
);
