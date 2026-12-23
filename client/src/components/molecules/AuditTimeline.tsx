import React from 'react';
import { AuditEntryItem } from '../../types/request.types';

interface AuditTimelineProps {
  entries: AuditEntryItem[];
}

export const AuditTimeline: React.FC<AuditTimelineProps> = ({ entries }) => {
  return (
    <div className="card">
      <h2>Audit Timeline</h2>
      {entries.length === 0 ? (
        <p className="page-meta">No audit entries yet.</p>
      ) : (
        <ul className="timeline">
          {entries.map((entry) => (
            <li key={entry.id} className="timeline-item">
              <div className="toolbar" style={{ marginBottom: '0.25rem' }}>
                <strong>
                  {entry.action} — {entry.actorName}
                  {entry.actorRole ? ` (${entry.actorRole})` : ''}
                </strong>
                <span className="page-meta">
                  {new Date(entry.createdAt).toLocaleString()}
                </span>
              </div>
              {entry.onBehalfOfName && (
                <div className="page-meta">
                  Acted on behalf of {entry.onBehalfOfName}
                </div>
              )}
              {entry.comment && (
                <div className="comment-bubble">Comment: &ldquo;{entry.comment}&rdquo;</div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
