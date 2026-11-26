import { useState } from 'react';
import { API } from '../lib/api';

function ResetPassword() {

  const [token] =
    useState(
      () =>
        new URLSearchParams(
          window.location.search
        ).get('token') || ''
    );

  const [password, setPassword] =
    useState('');

  const [confirm, setConfirm] =
    useState('');

  const [busy, setBusy] =
    useState(false);

  const [error, setError] =
    useState('');

  const submit = async (e) => {

    e.preventDefault();

    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }

    setBusy(true);
    setError('');

    try {
      const r = await fetch(
        API() + '/auth/reset-password',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            token,
            password
          })
        }
      );

      const d = await r
        .json()
        .catch(() => ({}));

      if (!r.ok) {
        throw new Error(
          d.detail ||
          'Reset failed'
        );
      }

      // Sign the user in with the fresh token.
      localStorage.setItem(
        'pp_token',
        d.token
      );
      localStorage.setItem(
        'pp_user',
        JSON.stringify(d.user)
      );

      window.location.href =
        '/dashboard';
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="simple">

      <div className="simple-card">

        <div className="brand">

          <span className="mark">
            P
          </span>

          <b>PrepPilot</b>

        </div>


        <span className="eyebrow">
          CHOOSE A NEW PASSWORD
        </span>


        <h1>
          Reset your password
        </h1>


        {!token ? (

          <div className="error">
            This reset link is missing its
            token. Please request a new
            link from the
            {' '}
            <a href="/forgot-password">
              forgot password
            </a>
            {' '}
            page.
          </div>

        ) : (

          <form
            className="form"
            onSubmit={submit}
          >

            <label>

              New password

              <input
                required
                type="password"
                minLength={6}
                value={password}
                onChange={(e) =>
                  setPassword(
                    e.target.value
                  )
                }
                placeholder="At least 6 characters"
              />

            </label>


            <label>

              Confirm new password

              <input
                required
                type="password"
                minLength={6}
                value={confirm}
                onChange={(e) =>
                  setConfirm(
                    e.target.value
                  )
                }
                placeholder="Repeat the password"
              />

            </label>


            {error && (
              <div
                className="error"
                role="alert"
              >
                {error}
              </div>
            )}


            <button
              className="primary wide"
              disabled={busy}
            >
              {busy
                ? 'Resetting…'
                : 'Set new password'}
            </button>

          </form>

        )}

      </div>

    </div>
  );
}


export default ResetPassword;
