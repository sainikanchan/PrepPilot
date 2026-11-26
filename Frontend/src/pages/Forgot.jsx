import { useState } from 'react';
import { API } from '../lib/api';

function Forgot() {

  const [sent, setSent] =
    useState(false);

  const [email, setEmail] =
    useState('');

  const [busy, setBusy] =
    useState(false);

  const [error, setError] =
    useState('');

  const submit = async (e) => {

    e.preventDefault();

    setBusy(true);
    setError('');

    try {
      const r = await fetch(
        API() + '/auth/forgot-password',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ email })
        }
      );

      if (!r.ok && r.status !== 429) {
        const d = await r
          .json()
          .catch(() => ({}));
        throw new Error(
          d.detail ||
          'Request failed'
        );
      }

      if (r.status === 429) {
        const d = await r
          .json()
          .catch(() => ({}));
        throw new Error(
          d.detail ||
          'Too many requests. Try again later.'
        );
      }

      setSent(true);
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
          ACCOUNT RECOVERY
        </span>


        <h1>
          Reset your password
        </h1>


        <p>
          Enter the email associated with
          your account and we'll send you
          a reset link.
        </p>


        {sent ? (

          <div className="success">

            If an account exists for {email},
            a reset link has been sent.

          </div>

        ) : (

          <form
            className="form"
            onSubmit={submit}
          >

            <label>

              Email address

              <input
                required
                type="email"
                value={email}
                onChange={(e) =>
                  setEmail(
                    e.target.value
                  )
                }
                placeholder="you@example.com"
              />

            </label>


            {error && (
              <div className="error" role="alert">
                {error}
              </div>
            )}

            <button
              className="primary wide"
              disabled={busy}
            >
              {busy
                ? 'Sending…'
                : 'Send reset link'}
            </button>

          </form>

        )}

      </div>

    </div>
  );
}


export default Forgot;
