import React from 'react';
import { useSelector } from 'react-redux';
import { RootState } from '../app/store';

interface RoleWorkspacePageProps {
  title: string;
  description: string;
}

export const RoleWorkspacePage: React.FC<RoleWorkspacePageProps> = ({
  title,
  description,
}) => {
  const user = useSelector((state: RootState) => state.auth.user);

  return (
    <section className="card">
      <h1>{title}</h1>
      <p>{description}</p>
      {user && <p>Signed in as: {user.name} ({user.role})</p>}
    </section>
  );
};
