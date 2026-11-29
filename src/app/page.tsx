import Image from 'next/image';
import Link from 'next/link';
import { Mail, MapPin, Phone } from 'lucide-react';
import { PropertySearch } from '@/components/property-search';
import { PropertyCard } from '@/components/catalogue/property-card';
import { publicCatalogue } from '@/lib/catalogue/repository';
import { categoryPath, resultsHref } from '@/lib/catalogue/criteria';
import { business, localities } from '@/lib/site';

const services = [
  { type: 'residential', title: 'Residential properties', description: 'Apartments, villas and homes for purchase, rent or lease.', image: '/images/residential-interior.webp' },
  { type: 'commercial', title: 'Commercial properties', description: 'Offices and business premises for purchase, rent or lease.', image: '/images/commercial-exterior.webp' },
] as const;

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const featured = await publicCatalogue.featured();
  return (
    <>
      <section className="shell hero" aria-labelledby="home-title">
        <div className="hero-body">
          <div className="hero-copy">
            <p className="eyebrow"><MapPin size={15} aria-hidden="true" /> Pune, Maharashtra</p>
            <h1 id="home-title">Find your place<br className="desktop-break" /> <em>in Pune.</em></h1>
            <p className="hero-description">Buy, sell, rent or lease residential and commercial property with Pranjali Properties.</p>
            <a className="button button-dark" href="#search-query">Explore properties</a>
          </div>
          <figure className="hero-image">
            <Image src="/images/pune-architecture.webp" alt="" fill preload sizes="(max-width: 760px) 100vw, 60vw" quality={85} />
            <figcaption>Illustrative architecture</figcaption>
          </figure>
        </div>
        <div id="property-search" className="hero-search"><PropertySearch /></div>
      </section>

      <section id="services" tabIndex={-1} className="shell section services" aria-labelledby="services-title">
        <div className="section-heading">
          <h2 id="services-title">Explore by property type.</h2>
          <Link className="text-link" href="/properties">View all properties</Link>
        </div>
        <div className="services-grid">
          {services.map(({ type, title, description, image }) => (
            <Link className="service-card" key={type} href={categoryPath(type)}>
              <div className="service-image">
                <Image src={image} fill alt="" sizes="(max-width: 640px) 100vw, 50vw" />
                <span className="image-label">Illustrative</span>
              </div>
              <div className="service-copy">
                <h3>{title}</h3><p>{description}</p>
              </div>
            </Link>
          ))}
        </div>
        <ul className="transaction-links" aria-label="Browse by transaction">
          <li><Link href={categoryPath('sale')}>For sale</Link></li>
          <li><Link href={categoryPath('rent')}>For rent</Link></li>
          <li><Link href={categoryPath('lease')}>For lease</Link></li>
        </ul>
      </section>

      <section className="featured section" aria-labelledby="featured-title">
        <div className={featured.length ? 'shell' : 'shell featured-inner'}>
          <h2 id="featured-title">Featured properties</h2>
          {featured.length ? <div className="listing-grid">{featured.map((property) => <PropertyCard key={property.slug} property={property} />)}</div> :
            <div><p>There are no featured listings at the moment. Get in touch to ask about available properties.</p><Link className="text-link" href="#contact">Ask about availability</Link></div>}
        </div>
      </section>

      <section className="shell section localities" aria-labelledby="localities-title">
        <h2 id="localities-title">Pune neighbourhoods</h2>
        <ul>
          {localities.map((locality) => <li key={locality}><Link href={resultsHref('/properties', { q: locality, sort: 'newest', page: 1 })}><MapPin size={17} aria-hidden="true" />{locality}</Link></li>)}
        </ul>
      </section>

      <section id="about" tabIndex={-1} className="about section" aria-labelledby="about-title">
        <div className="shell about-inner">
          <div><p className="eyebrow">About us</p><h2 id="about-title">A Pune brokerage for homes and businesses.</h2></div>
          <div className="about-copy">
            <p>Pranjali Properties helps buyers, sellers, owners and tenants with residential and commercial property in Pune.</p>
            <h3>Work directly with the brokerage</h3>
            <p>Tell us your preferred neighbourhood, budget and timeline so we can discuss options that fit.</p>
          </div>
        </div>
      </section>

      <section id="contact" tabIndex={-1} className="shell section contact" aria-labelledby="contact-title">
        <div><p className="eyebrow">Get in touch</p><h2 id="contact-title">Let’s talk property.</h2><p>Tell us what you’re looking for in Pune.</p></div>
        <address>
          <a href={business.phoneHref}><Phone size={20} aria-hidden="true" />{business.phone}</a>
          <a href={`mailto:${business.email}`}><Mail size={20} aria-hidden="true" />{business.email}</a>
        </address>
      </section>
    </>
  );
}
