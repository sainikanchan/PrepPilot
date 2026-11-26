import { useState } from 'react';
import { api } from '../lib/api';

function Practice() {
  const [domain, setDomain] = useState('software-engineering');
  const [difficulty, setDifficulty] = useState('medium');
  const [question, setQuestion] = useState(null);
  const [answer, setAnswer] = useState('');
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const fetchQuestion = async () => {
    setBusy(true); setError(''); setResult(null); setAnswer('');
    try {
      const q = await api(`/practice/question?domain=${encodeURIComponent(domain)}&difficulty=${encodeURIComponent(difficulty)}`);
      setQuestion(q);
    } catch (e) { setError(e.message); setQuestion(null); }
    finally { setBusy(false); }
  };

  const evaluate = async () => {
    if (!answer.trim()) { setError('Type an answer first.'); return; }
    setBusy(true); setError('');
    try {
      const r = await api('/practice/evaluate', { method: 'POST', body: JSON.stringify({ questionId: question.questionId, answer: answer.trim() }) });
      setResult(r);
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  };

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <span className="eyebrow">PRACTICE MODE</span>
          <h1>Try a question with instant feedback.</h1>
          <p>Practice answers are evaluated by the same NLP service but are not saved as interviews, reports, or dashboard statistics.</p>
        </div>
      </div>

      <section className="panel">
        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <label>Domain
            <span className="select-wrap">
              <select className="select" value={domain} onChange={(e) => setDomain(e.target.value)}>
                <option value="software-engineering">Software Engineering</option>
                <option value="data-science">Data Science</option>
                <option value="product-management">Product Management</option>
                <option value="behavioral-hr">Behavioral / HR</option>
              </select>
              <span className="select-chevron" aria-hidden="true">▾</span>
            </span>
          </label>
          <label>Difficulty
            <span className="select-wrap">
              <select className="select" value={difficulty} onChange={(e) => setDifficulty(e.target.value)}>
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </select>
              <span className="select-chevron" aria-hidden="true">▾</span>
            </span>
          </label>
          <button className="primary" disabled={busy} onClick={fetchQuestion}>{question ? 'New question' : 'Get a question'}</button>
        </div>

        {error && <div className="error" style={{ marginTop: '12px' }}>{error}</div>}

        {question && (
          <>
            <p style={{ marginTop: '16px' }}><b>{question.text}</b> <small>· {question.difficulty} · {question.category}</small></p>
            <textarea rows="6" className="answer-box" value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="Type your practice answer here…" />
            <button className="primary" style={{ marginTop: '10px' }} disabled={busy} onClick={evaluate}>{busy ? 'Analyzing…' : 'Get feedback'}</button>
          </>
        )}

        {result && (
          <div style={{ marginTop: '18px', borderTop: '1px solid rgba(0,0,0,.08)', paddingTop: '14px' }}>
            <h3>Feedback ({result.analysis.score}/100)</h3>
            <small>Relevance {result.analysis.relevanceScore} · Technical depth {result.analysis.technicalScore} · Clarity {result.analysis.clarityScore} · Completeness {result.analysis.completeness}</small>
            <p><b>Covered:</b> {(result.analysis.matchedConcepts || []).join(', ') || 'None'}</p>
            <p><b>Missing:</b> {(result.analysis.missingConcepts || []).join(', ') || 'None'}</p>
            {(result.analysis.feedback || []).map((f) => <p key={f}>• {f}</p>)}
            {result.analysis.starAnalysis?.required && <p><b>STAR:</b> {Object.entries(result.analysis.starAnalysis.components || {}).filter(([, p]) => p).map(([k]) => k).join(', ') || 'No components detected'} · {result.analysis.starAnalysis.score}/100</p>}
          </div>
        )}
      </section>
    </div>
  );
}


export default Practice;
