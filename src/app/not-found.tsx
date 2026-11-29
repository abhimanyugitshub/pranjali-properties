import Link from 'next/link';

export default function NotFound() {
  return (
    <section className="shell section missing-page" aria-labelledby="missing-title">
      <h1 id="missing-title">Page not found</h1>
      <p>The page may have moved or the property may no longer be published.</p>
      <Link className="button button-dark" href="/properties">Browse properties</Link>
    </section>
  );
}
