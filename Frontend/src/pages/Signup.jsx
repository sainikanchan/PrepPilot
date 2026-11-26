import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Icon } from '../components/Icon';
import { AuthLayout } from '../components/AuthLayout';

function Signup() {
  const { signup } = useAuth();
  const nav = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [pass, setPass] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  return (
    <AuthLayout signup>

      <span className="eyebrow">
        GET STARTED
      </span>

      <h2>
        Create your account
      </h2>

      <p className="auth-sub">
        Set up your workspace and start practicing smarter.
      </p>

      {err && (
        <div className="error">
          {err}
        </div>
      )}

      <form
        className="form"
        onSubmit={async (e) => {
          e.preventDefault();

          setErr('');
          setBusy(true);

          try {
            await signup(
              name,
              email,
              pass
            );

            sessionStorage.setItem(
              'pp_notice',
              'Account created successfully. Please sign in to continue.'
            );

            nav('/login');

          } catch (x) {
            setErr(x.message);

          } finally {
            setBusy(false);
          }
        }}
      >

        <label>
          Full name

          <input
            value={name}
            onChange={(e) =>
              setName(e.target.value)
            }
            placeholder="Your name"
            required
          />
        </label>

        <label>
          Email address

          <input
            value={email}
            onChange={(e) =>
              setEmail(e.target.value)
            }
            type="email"
            placeholder="you@example.com"
            required
          />
        </label>

        <label>
          Password

          <input
            value={pass}
            onChange={(e) =>
              setPass(e.target.value)
            }
            type="password"
            placeholder="At least 8 characters"
            required
            minLength="8"
          />
        </label>

        <button
          className="primary wide"
          disabled={busy}
        >
          {busy
            ? 'Creating account…'
            : 'Create account'}

          <Icon n="arrow" s={16} />
        </button>

      </form>

      <p className="auth-foot">
        Already have an account?

        <button
          className="link"
          onClick={() => nav('/login')}
        >
          Log in
        </button>
      </p>

    </AuthLayout>
  );
}


export default Signup;
