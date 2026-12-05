import React from 'react';

type Props = {
  title: string;
  description?: string;
};

export const PlaceholderPage: React.FC<Props> = ({
  title,
  description = 'This module is planned for a later phase. Navigation and permissions are ready.'
}) => {
  return (
    <div className="card-surface" style={{ padding: '1.5rem', maxWidth: 720 }}>
      <h2 className="display" style={{ marginTop: 0 }}>
        {title}
      </h2>
      <p style={{ color: 'var(--ink-muted)', marginBottom: 0 }}>{description}</p>
    </div>
  );
};
