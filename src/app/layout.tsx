import type { Metadata } from 'next';
import '@fontsource-variable/dm-sans/wght.css';
import '@fontsource/instrument-serif/400.css';
import '@fontsource/instrument-serif/400-italic.css';
import { SiteHeader } from '@/components/site-header';
import { SiteFooter } from '@/components/site-footer';
import { business } from '@/lib/site';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'Pranjali Properties | Real Estate Brokerage in Pune', template: '%s | Pranjali Properties' },
  description: 'Pranjali Properties is a Pune brokerage for residential and commercial property sales, purchases, rentals and leasing.',
  icons: { icon: '/images/pranjali-logo.webp' },
  openGraph: { type: 'website', locale: 'en_IN', siteName: business.name },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-IN">
      <body>
        <a className="skip-link" href="#main-content">Skip to main content</a>
        <SiteHeader />
        <main id="main-content" tabIndex={-1}>{children}</main>
        <SiteFooter />
      </body>
    </html>
  );
}
