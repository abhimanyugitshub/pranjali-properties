import { editorialImageId, safeEditorialLink, type Node } from './model';

// Normalise the editor schema at the action boundary. SQL independently validates
// the resulting document and scopes every selected image to the current article.
export function cleanDocument(value: unknown, depth = 0): Node {
  if (!value || typeof value !== 'object' || depth > 10) throw new Error('Article formatting is invalid or nested too deeply.');
  const node = value as Node;
  const { type } = node;
  if (!['doc','paragraph','text','hardBreak','heading','bulletList','orderedList','listItem','blockquote','image'].includes(type)) {
    throw new Error('Remove any unsupported formatting and try again.');
  }

  if (type === 'image') {
    const src = node.attrs?.src;
    const alt = typeof node.attrs?.alt === 'string' ? node.attrs.alt.trim() : '';
    const title = typeof node.attrs?.title === 'string' ? node.attrs.title.trim() : '';
    if (!editorialImageId(src) || !alt || alt.length > 180 || title.length > 300) {
      throw new Error('Use uploaded images and provide a short image description.');
    }
    return { type, attrs: { src, alt, ...(title && { title }) } };
  }

  if (type === 'text') {
    if (typeof node.text !== 'string' || !node.text) throw new Error('The article contains an invalid text block.');
    const marks = node.marks?.map((mark) => {
      if (mark.type === 'bold' || mark.type === 'italic') return { type: mark.type };
      const href = mark.type === 'link' && safeEditorialLink(mark.attrs?.href);
      if (!href) throw new Error('Links must use HTTPS or a page path on this website.');
      return { type: 'link', attrs: { href } };
    });
    return { type, text: node.text, ...(marks?.length && { marks }) };
  }
  if (node.content && (!Array.isArray(node.content) || node.content.length > 200)) throw new Error('This article has too many blocks.');
  return { type, ...(type === 'heading' && { attrs: { level: node.attrs?.level === 3 ? 3 : 2 } }),
    ...(node.content?.length && { content: node.content.map((child) => cleanDocument(child, depth + 1)) }),
  };
}
