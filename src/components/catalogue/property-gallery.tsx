'use client';

import Image from 'next/image';
import { useState } from 'react';
import type { PropertyPhoto } from '@/lib/catalogue/model';
import { isDirectPhoto } from '@/lib/catalogue/presentation';

export function PropertyGallery({ photos }: { photos: readonly PropertyPhoto[] }) {
  const [index, setIndex] = useState(0);
  const photo = photos[index];
  if (!photo) return null;

  return (
    <section className="property-gallery" aria-label="Property photos">
      <figure id="selected-photo">
        <div className="property-gallery-image">
          <Image src={photo.src} alt={photo.alt} fill sizes="(max-width: 800px) 100vw, 72vw" loading="eager" unoptimized={isDirectPhoto(photo.src)} />
        </div>
        {(photo.caption || photos.length > 1) && <figcaption aria-live="polite">{photo.caption}{photos.length > 1 && <span>Photo {index + 1} of {photos.length}</span>}</figcaption>}
      </figure>
      {photos.length > 1 && (
        <ul className="gallery-thumbs" aria-label="Choose a photo">
          {photos.map((item, position) => (
            <li key={item.src}>
              <button type="button" aria-label={`Show photo ${position + 1}${item.alt ? `, ${item.alt}` : ''}`} aria-pressed={position === index} aria-controls="selected-photo" onClick={() => setIndex(position)}>
                <Image src={item.src} alt="" fill sizes="112px" unoptimized={isDirectPhoto(item.src)} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
