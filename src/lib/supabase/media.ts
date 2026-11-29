export const mediaBucket = 'property-media';
export const mediaLimit = 4 * 1024 * 1024;
export const multipartLimit = mediaLimit + 64 * 1024;
export const mediaKinds = ['photo', 'floor-plan', 'brochure', 'document'] as const;
export type MediaKind = (typeof mediaKinds)[number];

export const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const jpg = [0xff, 0xd8, 0xff];
const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

export function validMedia(kind: MediaKind, declared: string, content: Uint8Array) {
  if (content.length < 12 || content.length > mediaLimit) return null;
  const ascii = (start: number, end: number) => new TextDecoder('ascii').decode(content.subarray(start, end));
  const startsWith = (signature: number[]) => signature.every((byte, index) => content[index] === byte);

  if (declared === 'application/pdf' && kind !== 'photo' && ascii(0, 5) === '%PDF-' && /%%EOF\s*$/.test(ascii(-1024, content.length))) return 'pdf';
  if (kind === 'brochure') return null;
  if (declared === 'image/jpeg' && startsWith(jpg) && content.at(-2) === 0xff && content.at(-1) === 0xd9) return 'jpg';
  if (declared === 'image/png' && startsWith(png) && ascii(-8, -4) === 'IEND') return 'png';
  if (declared === 'image/webp' && ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP' &&
      new DataView(content.buffer, content.byteOffset, content.byteLength).getUint32(4, true) + 8 === content.length) return 'webp';
  return null;
}
