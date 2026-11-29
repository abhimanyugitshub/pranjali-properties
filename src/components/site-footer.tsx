import Image from 'next/image';
import Link from 'next/link';
import { business } from '@/lib/site';
import { categoryPath } from '@/lib/catalogue/criteria';

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="shell footer-content">
        <div>
          <Link className="wordmark" href="/">
            <Image src="/images/pranjali-logo.webp" alt="" width={48} height={48} />
            <span>{business.name}</span>
          </Link>
          <p>{business.location}, India</p>
        </div>
        <nav className="footer-links" aria-label="Explore">
          <Link href={categoryPath('residential')}>Residential</Link>
          <Link href={categoryPath('commercial')}>Commercial</Link>
          <Link href="/#contact">Contact</Link>
        </nav>
        <nav className="footer-links" aria-label="Social media">
          <a href={business.instagram}>Instagram</a>
          <a href={business.facebook}>Facebook</a>
        </nav>
      </div>
      <div className="shell footer-bottom">© {new Date().getFullYear()} {business.name}</div>
    </footer>
  );
}
