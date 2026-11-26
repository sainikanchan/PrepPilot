function AuthLayout({
  children,
  signup = false
}) {
  return (
    <div className="auth">

      <section className="auth-left">

        <div className="brand">
          <span className="mark">P</span>
          <b>PrepPilot</b>
        </div>

        <div className="auth-copy">

          <span className="eyebrow">
            AI-POWERED INTERVIEW PREPARATION
          </span>

          <h1>
            {signup
              ? 'Your next interview starts with practice.'
              : 'Practice the interview, not just the answers.'}
          </h1>

          <p>
            Adaptive mock interviews, real-time coaching
            and actionable feedback — designed to make
            your next interview stronger.
          </p>

          <div className="auth-features">

            <div>
              <b>01</b>
              <span>Adaptive questions</span>
            </div>

            <div>
              <b>02</b>
              <span>Real-time coaching</span>
            </div>

            <div>
              <b>03</b>
              <span>Performance reports</span>
            </div>

          </div>

        </div>

      </section>

      <section className="auth-right">

        <div className="auth-card">

          <div className="auth-logo">
            <span className="mark small">P</span>
            <b>PrepPilot</b>
          </div>

          {children}

        </div>

      </section>

    </div>
  );
}


export { AuthLayout };
