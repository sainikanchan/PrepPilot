import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { AuthLayout } from '../components/AuthLayout';

function Landing() {
  const nav = useNavigate();

  return (
    <AuthLayout>

      <span className="eyebrow">
        FREE TO START
      </span>

      <h2>
        Interview practice that adapts to you
      </h2>

      <p className="auth-sub">
        Answer adaptive mock-interview questions with speech or text, get
        per-answer feedback and a full performance report, and track your
        progress across sessions.
      </p>

      <div className="form">

        <button
          className="primary wide"
          onClick={() => nav('/signup')}
        >
          Create free account
        </button>

        <button
          className="secondary wide"
          onClick={() => nav('/login')}
        >
          I already have an account
        </button>

      </div>

      <p
        className="auth-foot"
        style={{ marginTop: '14px' }}
      >
        Camera and speech metrics are analyzed in your browser and never
        uploaded.
      </p>

    </AuthLayout>
  );
}


function IndexRoute() {
  const { user } = useAuth();
  return user ? (
    <Navigate to="/dashboard" replace />
  ) : (
    <Landing />
  );
}


export { Landing, IndexRoute };
