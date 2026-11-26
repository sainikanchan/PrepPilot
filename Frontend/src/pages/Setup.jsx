import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { Icon } from '../components/Icon';
import { Title } from '../components/ui';

const domains = [
  [
    'software',
    'Software Engineering',
    'DSA, system design, coding'
  ],
  [
    'data',
    'Data Science',
    'ML, statistics, case studies'
  ],
  [
    'product',
    'Product Management',
    'Strategy, metrics, execution'
  ],
  [
    'behavioral',
    'Behavioral / HR',
    'STAR-based soft skills'
  ]
];

function Setup() {
  const { user } = useAuth();
  const nav = useNavigate();

  const [domain, setDomain] =
    useState('software');

  const [diff, setDiff] =
    useState('medium');

  const [questionCount, setQuestionCount] = useState(5);

  const [busy, setBusy] =
    useState(false);

  const [error, setError] =
    useState('');

  const [step, setStep] = useState(1);
  const [rulesAck, setRulesAck] = useState(false);

  const startInterview = async () => {
    if (busy) return;
    // Independently verify acknowledgment before anything starts.
    if (!rulesAck) {
      setError('Please read and accept the interview rules before starting.');
      return;
    }

    setBusy(true);
    setError('');

    try {
      const backendDomain =
        domain === 'software'
          ? 'software-engineering'
          : domain === 'data'
          ? 'data-science'
          : domain === 'product'
          ? 'product-management'
          : 'behavioral-hr';

      const session = await api(
        '/interviews/start',
        {
          method: 'POST',
          body: JSON.stringify({
            domain: backendDomain,
            difficulty: diff,
            questionCount
          })
        }
      );

      localStorage.setItem(`pp_session_${user?.id || 'guest'}`, JSON.stringify(session));

      nav('/interview');

    } catch (e) {
      setError(
        e.message ||
        'Could not start interview'
      );

    } finally {
      setBusy(false);
    }
  };

  if (step === 2) {

    return (

      <div className="page">

        <section className="panel" style={{ maxWidth: '680px', margin: '40px auto', textAlign: 'left' }}>

          <span className="eyebrow">INTERVIEW SETUP · STEP 2 OF 2</span>

          <h2>Interview Rules &amp; Regulations</h2>

          <ul style={{ paddingLeft: '20px', lineHeight: 1.9 }}>
            <li>Keep your face visible in the camera frame during the interview.</li>
            <li>Camera and microphone are used for interview practice features.</li>
            <li>Face visibility and interview-tab switching are monitored for practice feedback.</li>
            <li>Stay on the interview tab during the practice session.</li>
            <li>You can answer by speaking or typing.</li>
            <li>Your answers are analyzed by the automated NLP evaluation system.</li>
            <li>The browser cannot completely prevent tab switching.</li>
          </ul>

          <label style={{ display: 'flex', gap: '8px', alignItems: 'center', marginTop: '14px' }}>
            <input
              type="checkbox"
              checked={rulesAck}
              onChange={(e) => setRulesAck(e.target.checked)}
            />
            <span>I have read and agree to follow these interview rules.</span>
          </label>

          {error && <div className="error" style={{ marginTop: '12px' }}>{error}</div>}

          <div style={{ display: 'flex', gap: '10px', marginTop: '18px' }}>
            <button className="secondary" disabled={busy} onClick={() => { setError(''); setStep(1); }}>
              Back
            </button>
            <button className="primary" disabled={busy || !rulesAck} onClick={startInterview}>
              {busy ? 'Starting interview…' : 'Start interview'}
              <Icon n="arrow" />
            </button>
          </div>

        </section>

      </div>

    );
  }

  return (
    <div className="page">

      <div className="page-head">

        <div>

          <span className="eyebrow">
            INTERVIEW SETUP
          </span>

          <h1>
            Let's set up your mock interview
          </h1>

          <p>
            Choose a domain and difficulty.
            The AI adapts follow-up questions
            based on how you respond.
          </p>

        </div>

        <button
          className="secondary"
          onClick={() =>
            nav('/dashboard')
          }
        >
          ← Dashboard
        </button>

      </div>


      <div className="setup">

        <div>

          <section className="panel setup-box">

            <Title
              t="Choose a domain"
              d="Pick the track that best matches the role you're preparing for."
            />

            <div className="domains">

              {domains.map((d) => (

                <button
                  className={
                    domain === d[0]
                      ? 'choice selected'
                      : 'choice'
                  }
                  key={d[0]}
                  onClick={() =>
                    setDomain(d[0])
                  }
                >

                  <span className="tile">

                    <Icon
                      n={
                        d[0] === 'software'
                          ? 'dash'
                          : d[0] === 'data'
                          ? 'file'
                          : d[0] === 'product'
                          ? 'star'
                          : 'user'
                      }
                    />

                  </span>

                  <span>

                    <b>{d[1]}</b>
                    <small>{d[2]}</small>

                  </span>

                  {domain === d[0] && (
                    <i>✓</i>
                  )}

                </button>

              ))}

            </div>

          </section>


          <section className="panel setup-box">

            <Title
              t="Set difficulty"
              d="Start where you're comfortable — the session adjusts as you answer."
            />

            <div className="difficulties">

              {[
                [
                  'easy',
                  'Easy',
                  'Warm-up questions and lighter depth.'
                ],
                [
                  'medium',
                  'Medium',
                  'Balanced mix of depth and breadth.'
                ],
                [
                  'hard',
                  'Hard',
                  'Deep reasoning and challenging follow-ups.'
                ]
              ].map((d) => (

                <button
                  className={
                    diff === d[0]
                      ? 'difficulty selected'
                      : 'difficulty'
                  }
                  key={d[0]}
                  onClick={() =>
                    setDiff(d[0])
                  }
                >

                  <span>
                    {diff === d[0] ? '✓' : ''}
                  </span>

                  <b>{d[1]}</b>
                  <small>{d[2]}</small>

                </button>

              ))}

            </div>

          </section>


          <section className="panel setup-box">

            <Title
              t="Choose question count"
              d="Select how many distinct questions you want in this session."
            />

            <label>Questions
              <span className="select-wrap">
                <select
                  className="select"
                  value={questionCount}
                  onChange={(event) => setQuestionCount(Number(event.target.value))}
                >
                  {[3, 4, 5, 6, 7, 8].map((count) => <option key={count} value={count}>{count} questions</option>)}
                </select>
                <span className="select-chevron" aria-hidden="true">▾</span>
              </span>
            </label>

          </section>

          <section className="panel setup-box">

            <Title
              t="Your session at a glance"
              d="A quick overview before you begin."
            />

            <div className="expect">

              <div>
                <Icon n="file" />
              <b>{questionCount} adaptive prompts</b>
                <small>Questions</small>
              </div>

              <div>
                <Icon n="clock" />
                <b>~{questionCount * 2} minute session</b>
                <small>Duration</small>
              </div>

              <div>
                <Icon n="video" />
                <b>Video + voice</b>
                <small>Format</small>
              </div>

            </div>

          </section>

        </div>


        <aside className="panel summary">

          <span className="eyebrow">
            SESSION SUMMARY
          </span>

          <h2>
            Ready to begin
          </h2>

          <p>
            <small>DOMAIN</small>

            <b>
              {
                domains.find(
                  (d) => d[0] === domain
                )?.[1]
              }
            </b>
          </p>

          <p>
            <small>DIFFICULTY</small>

            <b>
              {diff[0].toUpperCase() +
                diff.slice(1)}
            </b>
          </p>

          <p>
            <small>QUESTIONS</small>
            <b>{questionCount}</b>
          </p>

          <p>
            <small>EST. TIME</small>
            <b>~{questionCount * 2} min</b>
          </p>

          {error && (
            <div className="error">
              {error}
            </div>
          )}

          <button
            className="primary wide"
            disabled={busy}
            onClick={() => {
              if (!domain || !diff) {
                setError('Choose a domain and difficulty.');
                return;
              }
              if (!Number.isInteger(questionCount) || questionCount < 3 || questionCount > 8) {
                setError('Choose between 3 and 8 questions.');
                return;
              }
              setError('');
              setStep(2);
            }}
          >
            Next
            <Icon n="arrow" />
          </button>

          <div className="checklist">

            <b>Pre-flight checklist</b>

            <span>Camera and microphone permission requested on start</span>
            <span>Use a quiet room and a supported browser</span>
            <span>Profile context is optional</span>
            <span>During the interview, face visibility and tab switches are monitored to give you practice feedback</span>

          </div>

        </aside>

      </div>

    </div>
  );
}


export { domains, Setup };
