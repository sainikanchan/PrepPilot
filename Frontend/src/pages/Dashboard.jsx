import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { Icon } from '../components/Icon';
import { Title, Metric } from '../components/ui';

function Dashboard() {
  const { user } = useAuth();
  const nav = useNavigate();
  const [history, setHistory] = useState(null);
  const [activeSession, setActiveSession] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api('/reports/history').then(setHistory).catch((e) => setError(e.message));
    api('/interviews/current').then((data) => setActiveSession(data.session)).catch(() => setActiveSession(null));
  }, [user?.id]);
  const recent = history?.recent || [];
  return <div className="page">
    <section className="hero"><div><span className="eyebrow light">WORKSPACE OVERVIEW</span>
      <h1>Welcome back, <strong>{(user?.name || 'Candidate').split(' ')[0]}</strong></h1>
      <p>Your practice sessions and scores come from your account history.</p>
      <button className="hero-btn" onClick={() => nav('/interview-setup')}><Icon n="play" s={14} />Start interview</button>
    </div><div className="hero-stats"><Metric t="COMPLETED INTERVIEWS" v={history?.completedInterviews ?? '—'} n="Your completed sessions" />
      <Metric t="AVERAGE SCORE" v={history?.averageScore == null ? '—' : `${history.averageScore}%`} n="Across completed interviews" />
      <Metric t="LATEST SCORE" v={recent.length ? `${recent[0].score}%` : '—'} n={recent[0]?.domain?.replaceAll('-', ' ') || 'No completed session'} />
    </div></section>
    <Title t="Recent interviews" d="Your latest completed practice sessions." />
    {error && <div className="error">{error}</div>}
    {activeSession && activeSession.status === 'active' && <section className="panel"><h2>Continue your active interview</h2><p>Question {activeSession.currentQuestionIndex + 1} of {activeSession.questions.length} · {activeSession.domain.replaceAll('-', ' ')} · {activeSession.difficulty}</p><button className="primary" onClick={() => nav('/interview')}>Resume interview <Icon n="arrow" /></button></section>}
    {!history ? <section className="panel">Loading your interview history…</section> : recent.length ? <section className="panel">
      {recent.map((item) => <div className="row" key={item.sessionId}><div><b>{item.domain.replaceAll('-', ' ')}</b><span>{new Date(item.completedAt).toLocaleString()} · {item.difficulty} · {item.questionCount != null ? `${item.questionCount} questions` : 'question count unavailable'}</span></div><i className="green">Completed</i><strong>{item.score}</strong><button onClick={() => nav(`/report?sessionId=${item.sessionId}`)}>View report <Icon n="arrow" s={12} /></button></div>)}
    </section> : <section className="panel"><h2>No completed interviews yet</h2><p>Your scores and recent reports will appear here after your first practice session.</p><button className="primary" onClick={() => nav('/interview-setup')}>Start your first interview <Icon n="arrow" /></button></section>}
    {recent.length >= 2 && <section className="panel"><Title t="Score progress" d="Your most recent completed interview scores, oldest to latest." />
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: '10px', height: '140px', marginTop: '16px' }}>
        {[...recent].reverse().map((item) => (
          <div key={item.sessionId} style={{ flex: 1, textAlign: 'center' }}>
            <div style={{ height: `${Math.max(4, item.score)}%`, background: '#2563eb', borderRadius: '6px 6px 0 0', minHeight: '4px' }} />
            <small>{item.score}</small>
          </div>
        ))}
      </div>
    </section>}
    {recent.length === 1 && <section className="panel"><p>Complete one more interview to see your score progress over time.</p></section>}
    <div className="quick">{[['play','Start interview','Choose a domain and begin a practice session.','/interview-setup'],['star','Practice mode','Try one question with instant NLP feedback — no session recorded.','/practice'],['file','Privacy & data','How camera, microphone, and monitoring data are used.','/privacy'],['user','Your profile','Update your account profile and interview context.','/profile']].map(([icon,title,description,path])=><button className="quick-card" key={title} onClick={()=>nav(path)}><span className="tile"><Icon n={icon}/></span><b>{title}</b><p>{description}</p><small>Get started <Icon n="arrow" s={13}/></small></button>)}</div>
  </div>;
}



export default Dashboard;
