'use client';

import Link from 'next/link';

export default function AdminError({ reset }: { reset: () => void }) {
  return <div className="admin-workspace">
    <section className="admin-card">
      <h1>We couldn’t load this owner page</h1>
      <p>Try again or return to your listings.</p>
      <div className="admin-actions">
        <button className="button button-dark" onClick={reset}>Try again</button>
        <Link className="button button-outline" href="/admin">Back to listings</Link>
      </div>
    </section>
  </div>;
}
