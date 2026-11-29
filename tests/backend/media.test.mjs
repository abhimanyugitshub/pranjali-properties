import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { mediaLimit, validMedia } from '../../src/lib/supabase/media.ts';

test('checks file content, upload size, declared MIME and kind together', async () => {
  const pdf = await readFile(new URL('../fixtures/fixture-document.pdf', import.meta.url));
  const photo = await readFile(new URL('../../public/images/pranjali-logo.webp', import.meta.url));
  assert.equal(validMedia('brochure', 'application/pdf', pdf), 'pdf');
  assert.equal(validMedia('floor-plan', 'image/webp', photo), 'webp');
  assert.equal(validMedia('photo', 'image/webp', photo), 'webp');
  assert.equal(validMedia('photo', 'application/pdf', pdf), null);
  assert.equal(validMedia('brochure', 'image/webp', photo), null);
  assert.equal(validMedia('photo', 'image/jpeg', photo), null);
  assert.equal(validMedia('photo', 'image/svg+xml', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>')), null);
  assert.equal(validMedia('brochure', 'application/pdf', pdf.subarray(0, -8)), null);
  assert.equal(validMedia('photo', 'image/webp', new Uint8Array(mediaLimit + 1)), null);
});
