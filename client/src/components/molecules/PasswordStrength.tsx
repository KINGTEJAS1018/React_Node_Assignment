import React from 'react';

const LEVELS = ['weak', 'fair', 'strong'] as const;
const LABELS = { weak: 'Weak password', fair: 'Fair password', strong: 'Strong password' };

function scorePassword(password: string): number {
  const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((re) => re.test(password)).length;
  if (password.length < 6) return 1;
  if (password.length >= 10 && classes >= 3) return 3;
  return password.length >= 8 && classes >= 2 ? 2 : 1;
}

export const PasswordStrength: React.FC<{ password: string }> = ({ password }) => {
  if (!password) return null;
  const score = scorePassword(password);
  const level = LEVELS[score - 1];

  return (
    <div className="strength">
      {LEVELS.map((_, index) => (
        <span
          key={index}
          className={`strength-seg${index < score ? ` on-${level}` : ''}`}
        />
      ))}
      <span>{LABELS[level]}</span>
    </div>
  );
};
