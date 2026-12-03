import React from 'react';

export default function StylistFeedback({ text }) {
  const lines = String(text || '').replace(/\*\*/g, '').split(/\n|•/).map(line =>
    line.replace(/^\s*(?:[-*]|\d+[.)])\s+/, '').trim()
  ).filter(Boolean);
  const rating = /^rating:/i.test(lines[0]) ? lines.shift() : null;
  return <>{rating && <strong>{rating}</strong>}
    {lines.length > 0 && <ul className="stylist-feedback">{lines.slice(0, 3).map((line, i) => <li key={i}>{line}</li>)}</ul>}
  </>;
}
