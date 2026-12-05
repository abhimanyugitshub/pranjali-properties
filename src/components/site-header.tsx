'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu, Phone, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { business } from '@/lib/site';

const navigation = [
  { href: '/', label: 'Home' },
  { href: '/properties', label: 'Properties' },
  { href: '/news', label: 'News' },
  { href: '/blogs', label: 'Blogs' },
  { href: '/#services', label: 'Services' },
  { href: '/#about', label: 'About' },
  { href: '/#contact', label: 'Contact' },
];

export function SiteHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);

  return (
    <header className="site-header" onKeyDown={(event) => {
      if (open && event.key === 'Escape') {
        setOpen(false);
        menuButton.current?.focus();
      }
    }}>
      <div className="shell header-inner">
        <Link className="wordmark" href="/" onClick={() => setOpen(false)}>
          <Image src="/images/pranjali-logo.webp" alt="" width={48} height={48} loading="eager" />
          <span>{business.name}</span>
        </Link>
        <button
          className="menu-toggle"
          ref={menuButton}
          type="button"
          aria-expanded={open}
          aria-controls="main-navigation"
          aria-label={open ? 'Close menu' : 'Open menu'}
          onClick={() => setOpen(!open)}
        >
          {open ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
        </button>
        <nav id="main-navigation" className="main-nav" aria-label="Main navigation" data-open={open}>
          {navigation.map(({ href, label }) => (
            <Link key={href} href={href} aria-current={pathname === href ? 'page' : undefined} data-active={!href.includes('#') && href !== '/' && pathname.startsWith(href + '/')} onClick={() => setOpen(false)}>
              {label}
            </Link>
          ))}
          <a className="menu-call" href={business.phoneHref}><Phone size={16} aria-hidden="true" /> Call us</a>
        </nav>
        <a className="button button-outline header-call" href={business.phoneHref}>
          <Phone size={16} aria-hidden="true" /> Call us
        </a>
      </div>
    </header>
  );
}
