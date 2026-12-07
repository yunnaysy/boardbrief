import React, { useEffect, useState } from 'react';
import { call } from './api.js';
import IssuePanel from './IssuePanel.jsx';
import BoardPage from './BoardPage.jsx';

export default function App() {
  const [boot, setBoot] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    call('boot').then(setBoot).catch((e) => setError(e.message));
  }, []);
  if (error) return <div className="panel"><div className="errorbar">{error}</div></div>;
  if (!boot) return <Skeleton />;
  return boot.surface === 'board' ? <BoardPage initial={boot} /> : <IssuePanel initial={boot} />;
}

function Skeleton() {
  return (
    <div className="panel" aria-busy="true">
      <div className="hero glass skeleton"><div className="sk sk-pill" /><div className="sk sk-line" /><div className="sk sk-line short" /></div>
      <div className="segmented skeleton"><div className="sk sk-line" /></div>
    </div>
  );
}
