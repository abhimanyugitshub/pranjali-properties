'use client';

export default function ApplicationError({ reset }: { reset: () => void }) {
  return (
    <section className="shell section missing-page" aria-labelledby="service-unavailable">
      <h1 id="service-unavailable">Page temporarily unavailable</h1>
      <p>Please try again in a moment.</p>
      <button type="button" className="button button-dark" onClick={reset}>Try again</button>
    </section>
  );
}
