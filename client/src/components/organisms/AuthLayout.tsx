import React from 'react';
import { Icon, IconName } from '../atoms/Icon';
import { LogoMark } from '../atoms/LogoMark';

const FEATURES: Array<{ icon: IconName; text: string }> = [
  { icon: 'bolt', text: 'Raise a request in a minute' },
  { icon: 'route', text: 'See exactly who approves next' },
  { icon: 'shield', text: 'Every action stays on the record' },
];

export const AuthLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="auth">
    <aside className="auth-brand">
      <div className="auth-logo">
        <LogoMark size={32} />
        <span>ApproveIt</span>
      </div>
      <h2>Approvals that never get lost</h2>
      <p>Leave, work from home and expense requests, routed to the right people.</p>
      <ul className="auth-features">
        {FEATURES.map((feature) => (
          <li key={feature.text}>
            <Icon name={feature.icon} />
            <span>{feature.text}</span>
          </li>
        ))}
      </ul>
    </aside>
    <div className="auth-panel">
      <section className="auth-card">{children}</section>
    </div>
  </div>
);
