import React, { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api';
import { Icon } from '../components/Icon';
import { Title } from '../components/ui';

function Report() {

  const nav = useNavigate();
  const [searchParams] = useSearchParams();
  // Re-fetch whenever the sessionId in the URL changes: the component stays
  // mounted across /report <-> /report?sessionId=X navigations.
  const sessionId = searchParams.get('sessionId');

  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  React.useEffect(() => {
    setLoading(true);
    setError('');
    api(sessionId ? `/reports/${encodeURIComponent(sessionId)}` : '/reports/latest')
      .then(setReport).catch((e) => setError(e.message)).finally(() => setLoading(false));
  }, [sessionId]);

  const downloadPdf = async () => {
    if (!report) return;

    try {
      const { jsPDF } = await import('jspdf');
      const doc = new jsPDF({ unit: 'pt', format: 'a4' });
      const margin = 48;
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const maxWidth = pageWidth - margin * 2;
      let y = margin;

      const ensureSpace = (needed) => {
        if (y + needed > pageHeight - margin) {
          doc.addPage();
          y = margin;
        }
      };

      const writeLines = (text, { size = 11, bold = false, gap = 6 } = {}) => {
        doc.setFont('helvetica', bold ? 'bold' : 'normal');
        doc.setFontSize(size);
        const lines = doc.splitTextToSize(String(text), maxWidth);
        for (const line of lines) {
          ensureSpace(size + gap);
          doc.text(line, margin, y);
          y += size + gap;
        }
        y += gap;
      };

      writeLines('PrepPilot Interview Report', { size: 20, bold: true, gap: 4 });
      writeLines(`Overall score: ${report.score}/100`, { size: 13, bold: true });
      writeLines(`Domain: ${report.domain.replaceAll('-', ' ')} · Difficulty: ${report.difficulty} · Questions: ${report.answerAnalysis?.answersEvaluated ?? 'Not available'}`);
      writeLines('Scores are heuristic feedback from an automated NLP evaluation and are not a definitive measure of interview ability.', { size: 9 });

      writeLines('Category Scores', { size: 14, bold: true });
      (report.skillCards || []).forEach((x) => writeLines(`• ${x.name}: ${x.score}/100`));

      if (report.confidenceAnalysis?.available) {
        writeLines('Delivery Estimates', { size: 14, bold: true });
        const c = report.confidenceAnalysis;
        writeLines(`• Delivery estimate: ${c.confidenceScore}/100 · Eye contact: ${c.eyeContactScore}/100 · Speech pace: ${c.speechPaceScore}/100 · Pause control: ${c.pauseControlScore}/100 · Face presence: ${c.facePresenceScore}/100`);
      }

      writeLines('Strengths', { size: 14, bold: true });
      (report.strengths || []).forEach((x) => writeLines(`• ${x}`));
      writeLines('Areas for Improvement', { size: 14, bold: true });
      (report.weaknesses || []).forEach((x) => writeLines(`• ${x}`));
      writeLines('Recommendations', { size: 14, bold: true });
      (report.recommendations || []).forEach((x) => writeLines(`• ${x}`));

      writeLines('Answer-by-Answer Review', { size: 14, bold: true });
      (report.answerAnalysis?.details || []).forEach((item, index) => {
        const evalStatus = item.evaluationStatus || 'evaluated';
        const statusLabel = evalStatus === 'insufficient_content' ? 'Insufficient content' :
                           evalStatus === 'skipped' ? 'Skipped' : 'Evaluated';
        writeLines(`Question ${index + 1} · ${item.difficulty} · ${item.category} · Status: ${statusLabel}`, { bold: true });
        writeLines(item.question, { size: 10 });
        writeLines(`Your answer: ${item.answer || '(no answer submitted)'}`, { size: 10 });
        writeLines(`Score ${item.score} · Relevance ${item.relevance} · Clarity ${item.clarity} · Completeness ${item.completeness}`, { size: 10 });
        (item.feedback || []).forEach((f) => writeLines(`Feedback: ${f}`, { size: 10 }));
        if (evalStatus === 'insufficient_content') {
          writeLines('Insufficient content to evaluate. Please provide a more detailed answer for meaningful feedback.', { size: 10 });
        }
        if (evalStatus === 'skipped') {
          writeLines('This question was skipped. No answer was provided.', { size: 10 });
        }
        if (item.starAnalysis?.required) {
          writeLines(`STAR: ${Object.entries(item.starAnalysis.components || {}).filter(([, p]) => p).map(([k]) => k).join(', ') || 'No components detected'} · ${item.starAnalysis.score}/100`, { size: 10 });
        }
        y += 6;
      });

      doc.save('PrepPilot-interview-report.pdf');
    } catch {
      alert('PDF generation failed. The normal report remains available.');
    }
  };

  const download = async () => {
    if (!report) return;

    const confidence = report.confidenceAnalysis || {};

    const text = [
      'PrepPilot Interview Report',
      `Overall score: ${report.score}/100`,
      `Domain: ${report.domain.replaceAll('-', ' ')}`,
      `Difficulty: ${report.difficulty}`,
      '',
      'Skill Breakdown',
      ...report.skillCards.map((x) => `${x.name}: ${x.score}/100`),
      '',
      'Delivery Analysis',
      ...(confidence.available ? [
        `Interview delivery estimate: ${confidence.confidenceScore}/100`,
        `Eye contact estimate: ${confidence.eyeContactScore}/100`,
        `Speech pace estimate: ${confidence.speechPaceScore}/100`,
        `Pause control estimate: ${confidence.pauseControlScore}/100`,
        `Face presence: ${confidence.facePresenceScore}/100`,
        `Facial engagement: ${confidence.expressionEngagementScore}/100`
      ] : ['No camera or speech recognition metrics were available.']),
      '',
      'Strengths',
      ...report.strengths.map((x) => `- ${x}`),
      '',
      'Focus Areas',
      ...report.weaknesses.map((x) => `- ${x}`),
      '',
      'Recommendations',
      ...report.recommendations.map((x) => `- ${x}`),
      '',
      'Answer-by-Answer Review',
      ...(report.answerAnalysis?.details || []).map((item, index) => {
        const evalStatus = item.evaluationStatus || 'evaluated';
        const statusLabel = evalStatus === 'insufficient_content' ? 'Insufficient content' :
                           evalStatus === 'skipped' ? 'Skipped' : 'Evaluated';
        return [
          `Question ${index + 1} · ${item.difficulty} · ${item.category} · Status: ${statusLabel}`,
          item.question,
          `Your answer: ${item.answer || '(no answer submitted)'}`,
          `Score ${item.score} · Relevance ${item.relevance} · Clarity ${item.clarity} · Completeness ${item.completeness}`,
          ...(item.feedback || []).map((f) => `Feedback: ${f}`),
          evalStatus === 'insufficient_content' ? 'Insufficient content to evaluate. Please provide a more detailed answer for meaningful feedback.' : '',
          evalStatus === 'skipped' ? 'This question was skipped. No answer was provided.' : '',
        ].filter(Boolean).join('\n');
      }).join('\n\n')
    ].join('\n');

    const blob = new Blob([text], { type: 'text/plain' });
    const a = document.createElement('a');
    const url = URL.createObjectURL(blob);
    a.href = url;
    a.download = 'PrepPilot-interview-report.txt';
    a.click();

    setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 1000);
  };

  const score = report?.score ?? 0;
  const confidence = report?.confidenceAnalysis || null;

  if (loading) return <div className="page"><section className="panel">Loading your report…</section></div>;
  if (error || !report) return <div className="page"><section className="panel"><h2>Report unavailable</h2><p>{error || 'Complete an interview to generate your first report.'}</p><button className="primary" onClick={() => nav('/interview-setup')}>Start an interview</button></section></div>;

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <span className="eyebrow">PERFORMANCE REPORT</span>
          <h1>Your interview feedback is ready.</h1>
          <p>
            Review your score, answer feedback, and the actions that will make your next interview sharper.
          </p>
        </div>

        <div className="actions">
          <button className="secondary" disabled={!report} onClick={download}>
            <Icon n="download" />
            Download as text
          </button>
          <button className="secondary" disabled={!report} onClick={downloadPdf}>
            <Icon n="download" />
            Download report as PDF
          </button>
          <button className="primary" onClick={() => nav('/interview-setup')}>
            Run another session
            <Icon n="arrow" />
          </button>
        </div>
      </div>

      <section className="panel report-top">
        <div className="score">
          {score}
          <small>/100</small>
        </div>

        <div>
          <span className="eyebrow">OVERALL SCORE</span>
          <h2>
            {report?.subtitle ||
              (score >= 85
                ? 'Strong interview performance'
                : 'Good foundation with room to improve')}
          </h2>
          <p>
            {report.domain.replaceAll('-', ' ')}
            {' · '}
            {report.difficulty} difficulty
          </p>
        </div>

        <span className="ready">Ready for review</span>
      </section>

      <section className="panel">
        <p><small>Note: Your answer scores are heuristic feedback from an automated NLP evaluation. They are not a definitive measure of your interview ability, and delivery metrics are estimates only.</small></p>
      </section>

      <section className="panel report-box">
        <Title
          t="Skill breakdown"
          d="A quick view of how your answers performed across the major dimensions."
        />
        <div className="skills">
          {(report?.skillCards || []).map((x) => (
            <div key={x.name}>
              <b>{x.name}</b>
              <strong>{x.score}</strong>
              <div className="bar">
                <i style={{ width: x.score + '%' }} />
              </div>
            </div>
          ))}
        </div>
      </section>

      {confidence?.available && (
        <section className="panel report-box">
          <Title
            t="Interview delivery confidence"
            d="AI-derived delivery signals based on your voice and camera analysis."
          />

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
              gap: '18px',
              marginTop: '20px'
            }}
          >
            <div className="stat">
              <span>DELIVERY CONFIDENCE</span>
              <b>{confidence.confidenceScore || 0}</b>
              <small>/100</small>
            </div>
            <div className="stat">
              <span>EYE CONTACT</span>
              <b>{confidence.eyeContactScore || 0}</b>
              <small>/100</small>
            </div>
            <div className="stat">
              <span>SPEECH PACE</span>
              <b>{confidence.speechPaceScore || 0}</b>
              <small>/100</small>
            </div>
            <div className="stat">
              <span>PAUSE CONTROL</span>
              <b>{confidence.pauseControlScore || 0}</b>
              <small>/100</small>
            </div>
            <div className="stat">
              <span>FACE PRESENCE</span>
              <b>{confidence.facePresenceScore || 0}</b>
              <small>/100</small>
            </div>
            <div className="stat">
              <span>FACIAL ENGAGEMENT</span>
              <b>{confidence.expressionEngagementScore || 0}</b>
              <small>/100</small>
            </div>
          </div>

          <div
            style={{
              marginTop: '18px',
              padding: '12px',
              borderRadius: '10px',
              border: '1px solid rgba(0,0,0,.08)'
            }}
          >
            <small>
              These scores are estimates from observable speech and facial signals.
              They are not a psychological or clinical measurement of confidence.
            </small>
          </div>
        </section>
      )}

      <div className="insights">
        <Insight t="Strengths" a={report?.strengths || []} />
        <Insight t="Focus areas" a={report?.weaknesses || []} />
        <Insight t="Recommendations" a={report?.recommendations || []} />
      </div>
      <section className="panel report-box">
        <Title t="Answer-by-answer feedback" d="Heuristic content analysis compared with each question's expected concepts." />
        {(report.answerAnalysis?.details || []).map((item, index) => <article key={`${index}-${item.question}`} style={{ borderTop: '1px solid rgba(0,0,0,.08)', padding: '16px 0' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
            <b>Question {index + 1} · {item.difficulty} · {item.category}</b>
            <span style={{
              padding: '2px 8px',
              borderRadius: '4px',
              fontSize: '11px',
              fontWeight: '600',
              background: item.evaluationStatus === 'insufficient_content' ? '#fff1f2' :
                          item.evaluationStatus === 'skipped' ? '#f1f5f9' :
                          '#e8f5e9',
              color: item.evaluationStatus === 'insufficient_content' ? '#be123c' :
                     item.evaluationStatus === 'skipped' ? '#475569' :
                     '#166534',
            }}>
              {item.evaluationStatus === 'insufficient_content' ? 'Insufficient content' :
               item.evaluationStatus === 'skipped' ? 'Skipped' : 'Evaluated'}
            </span>
          </div>
          <p>{item.question}</p>
          <small>Score {item.score} · Relevance {item.relevance} · Clarity {item.clarity} · Completeness {item.completeness}</small>
          <p><b>Covered:</b> {(item.coveredConcepts || []).join(', ') || 'None'}<br/><b>Missing:</b> {(item.missingConcepts || []).join(', ') || 'None'}</p>
          <p><b>Technical depth estimate:</b> {item.correctness == null ? 'Not assessed' : `${item.correctness}/100`}</p>
          <small style={{ color: '#556', fontStyle: 'italic' }}>
            This estimate is based on reference-answer similarity and expected-concept coverage.
            It does not verify factual correctness.
          </small>
          {(item.feedback || []).map((feedback) => <p key={feedback}>{feedback}</p>)}
          <small>{item.explanation}</small>
          {item.evaluationStatus === 'insufficient_content' && <p style={{ color: '#be123c', fontWeight: 500, marginTop: '8px' }}>Insufficient content to evaluate. Please provide a more detailed answer for meaningful feedback.</p>}
          {item.evaluationStatus === 'skipped' && <p style={{ color: '#475569', fontWeight: 500, marginTop: '8px' }}>This question was skipped. No answer was provided.</p>}
          {item.starAnalysis?.required && <p><b>STAR:</b> {Object.entries(item.starAnalysis.components || {}).filter(([,present])=>present).map(([key])=>key).join(', ') || 'No components detected'} · {item.starAnalysis.score}/100</p>}
        </article>)}
      </section>
      <section className="panel report-box"><Title t="Adaptive difficulty history" d="Rule-based changes after each evaluated answer." />
        {(report.adaptationHistory || []).length ? report.adaptationHistory.map((entry, index) => <p key={index}>Question {entry.afterQuestion}: {entry.from} → {entry.to} · score {entry.answerScore}. {entry.reason}</p>) : <p>No difficulty changes were needed or recorded.</p>}
      </section>
    </div>
  );
}

function Insight({ t, a }) {

  return (
    <section className="panel insight">

      <span className="tile">

        <Icon n="check" />

      </span>

      <h2>{t}</h2>

      {a.map((x) => (

        <p key={x}>
          ✓ {x}
        </p>

      ))}

    </section>
  );
}


export { Report, Insight };
