import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Icon } from '../components/Icon';
import { AuthLayout } from '../components/AuthLayout';

function Login() {
  const { login } = useAuth();
  const nav = useNavigate();

  const [email, setEmail] = useState('');
  const [pass, setPass] = useState('');
  const [show, setShow] = useState(false);
  const [err, setErr] = useState('');

  const [notice] = useState(
    () =>
      sessionStorage.getItem('pp_notice') || ''
  );

  React.useEffect(() => {
    sessionStorage.removeItem('pp_notice');
  }, []);

  return (
    <AuthLayout>

      <span className="eyebrow">
        WELCOME BACK
      </span>

      <h2>
        Log in to your workspace
      </h2>

      <p className="auth-sub">
        Continue building interview confidence.
      </p>

      {notice && (
        <div className="success">
          {notice}
        </div>
      )}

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

          try {
            await login(email, pass);
            nav('/dashboard');
          } catch (x) {
            setErr(x.message);
          }
        }}
      >

        <label>
          Email address

          <input
            type="email"
            value={email}
            onChange={(e) =>
              setEmail(e.target.value)
            }
            placeholder="you@example.com"
            required
          />
        </label>

        <label>
          Password

          <span className="pass">

            <input
              type={show ? 'text' : 'password'}
              value={pass}
              onChange={(e) =>
                setPass(e.target.value)
              }
              placeholder="At least 8 characters"
              required
            />

            <button
              type="button"
              onClick={() => setShow(!show)}
            >
              <Icon n="eye" s={18} />
            </button>

          </span>
        </label>

        <div
          className="form-row"
          style={{ justifyContent: 'flex-end' }}
        >

          <button
            type="button"
            className="link"
            onClick={() =>
              nav('/forgot-password')
            }
          >
            Forgot password?
          </button>

        </div>

        <button className="primary wide">
          Log in
          <Icon n="arrow" s={16} />
        </button>

      </form>

      <p className="auth-foot">
        New to PrepPilot?

        <button
          className="link"
          onClick={() => nav('/signup')}
        >
          Create an account
        </button>
      </p>

    </AuthLayout>
  );
}


export default Login;
