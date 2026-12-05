'use client';

import Image from 'next/image';
import Link from 'next/link';
import { EditorContent, useEditor, useEditorState } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import EditorImage from '@tiptap/extension-image';
import { startTransition, useActionState, useState, type FormEvent, type ReactNode } from 'react';
import { createEditorial, saveEditorial, transitionEditorial } from '@/app/admin/editorial/actions';
import { editorialImageId, imagePrefix, ownerEditorialHref, safeEditorialLink, type Draft, type Section } from '@/lib/editorial/model';

const internalImage = EditorImage.extend({
  renderHTML({ HTMLAttributes }) {
    const id = editorialImageId(HTMLAttributes.src);
    return ['img', { src: id ? '/admin/editorial/images/' + id : '', alt: HTMLAttributes.alt, title: HTMLAttributes.title }];
  },
});

function ActionForm({ action, children, enrich }: {
  action: (state: { error?: string }, form: FormData) => Promise<{ error?: string }>;
  children: (pending: boolean) => ReactNode;
  enrich?: (form: FormData) => void;
}) {
  const [state, dispatch, pending] = useActionState(action, {});
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    enrich?.(data);
    startTransition(() => dispatch(data));
  }
  return <form onSubmit={submit} aria-busy={pending}>
    {children(pending)}
    {state.error && <p role="alert" className="admin-error">{state.error}</p>}
  </form>;
}

export function NewEditorial({ section }: { section: Section }) {
  return <ActionForm action={createEditorial.bind(null, section)}>{(pending) => <>
    <div className="admin-fields"><label>Draft title<input name="title" required maxLength={160} /></label></div>
    <button className="button button-dark" disabled={pending}>Create draft</button>
  </>}</ActionForm>;
}

export function EditorialTransition({ section, item, action }: { section: Section; item: Draft; action: 'published' | 'unpublished' | 'archived' }) {
  const labels = { published: 'Publish article', unpublished: 'Unpublish article', archived: 'Archive article' };
  const confirm = { published: 'I reviewed this saved draft and approve publication.',
    unpublished: 'I want to hide this article from the public site.', archived: 'I want to archive this article and close it to editing.' };
  return <ActionForm action={transitionEditorial.bind(null, section, item.id, item.revision, action)}>{(pending) => <>
    <label className="admin-check"><input name="confirm" type="checkbox" required />{confirm[action]}</label>
    <button className={'button ' + (action === 'published' ? 'button-dark' : 'button-outline')} disabled={pending}>{labels[action]}</button>
  </>}</ActionForm>;
}

export function EditorialEditor({ section, item, initialImages, authors }: { section: Section; item: Draft; initialImages: string[]; authors: string[] }) {
  const [images, setImages] = useState(initialImages);
  const [cover, setCover] = useState(item.draft.cover ?? '');
  const [inlineImage, setInlineImage] = useState('');
  const [alt, setAlt] = useState('');
  const [caption, setCaption] = useState('');
  const [link, setLink] = useState('');
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);
  const data = item.draft;
  const readonly = item.status === 'archived';
  const editor = useEditor({
    immediatelyRender: false,
    content: data.body,
    editable: !readonly,
    extensions: [StarterKit.configure({
      heading: { levels: [2, 3] }, link: { openOnClick: false, autolink: false, linkOnPaste: false, defaultProtocol: 'https' },
      code: false, codeBlock: false, horizontalRule: false, strike: false, underline: false,
    }), internalImage],
    editorProps: { attributes: { role: 'textbox', 'aria-label': 'Article content', 'aria-multiline': 'true' } },
  });
  const active = useEditorState({ editor, selector: ({ editor }) => ({
    bold: editor?.isActive('bold'), italic: editor?.isActive('italic'), paragraph: editor?.isActive('paragraph'),
    heading: editor?.isActive('heading', { level: 2 }), subheading: editor?.isActive('heading', { level: 3 }),
    quote: editor?.isActive('blockquote'), bullets: editor?.isActive('bulletList'), numbered: editor?.isActive('orderedList'),
  }) });

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setUploading(true);
    setError('');
    try {
      const response = await fetch('/admin/editorial/upload', { method: 'POST', body: new FormData(form) });
      const result = await response.json();
      if (!response.ok || !result.id) setError(result.error ?? 'The image could not be uploaded.');
      else {
        setImages((previous) => [...previous, result.id]);
        setInlineImage(result.id);
        form.reset();
      }
    } catch { setError('The upload could not be confirmed. Reload the page before retrying.'); }
    finally { setUploading(false); }
  }

  function insertImage() {
    if (!editor || !inlineImage || !alt.trim()) { setError('Choose an uploaded image and describe it.'); return; }
    setError('');
    editor.chain().focus().setTextSelection(editor.state.selection.to)
      .setImage({ src: imagePrefix + inlineImage, alt: alt.trim(), title: caption.trim() }).run();
    setAlt('');
    setCaption('');
  }

  function addLink() {
    const href = safeEditorialLink(link.trim());
    if (!href || editor?.state.selection.empty) {
      setError('Select the text to link, then enter an HTTPS address or website path.');
      return;
    }
    setError('');
    editor?.chain().focus().setLink({ href }).run();
    setLink('');
  }

  return <>
    {!readonly && <section className="admin-card">
      <h2>Article images</h2><p>Upload an image to use as a cover or within this article. JPEG, PNG and WebP files up to 4 MiB.</p>
      <form onSubmit={upload}>
        <input type="hidden" name="article" value={item.id} /><input type="hidden" name="section" value={section} />
        <input type="hidden" name="revision" value={item.revision} />
        <div className="admin-fields"><label>Choose an image file<input type="file" name="file" accept="image/jpeg,image/png,image/webp" required /></label></div>
        <button className="button button-outline" disabled={uploading}>{uploading ? 'Uploading…' : 'Upload image'}</button>
        <p role="status">{images.length === 1 ? '1 image available' : images.length ? images.length + ' images available' : 'No uploaded images yet.'}</p>
      </form>
    </section>}
    <ActionForm action={saveEditorial.bind(null, section, item.id, item.revision)}
      enrich={(form) => form.set('body', JSON.stringify(editor?.getJSON() ?? data.body ?? { type: 'doc' }))}>
      {(pending) => <>
        <fieldset disabled={readonly || pending} className="editorial-fields">
          <legend className="sr-only">Article draft</legend>
          <section className="admin-card">
            <h2>Article details</h2>
            <div className="admin-fields">
              <label>Title<input name="title" defaultValue={data.title} maxLength={160} required /></label>
              {section === 'news' ? <>
                <label>Author or source<input name="byline" defaultValue={data.byline} maxLength={100} /></label>
                <label>Original source link<input name="source" type="url" defaultValue={data.source} maxLength={590} placeholder="https://" /></label>
              </> : <>
                <label>Blog author<select name="byline" defaultValue={data.byline ?? ''}><option value="">Choose an author</option>
                  {authors.map((name) => <option key={name}>{name}</option>)}
                </select></label>
                <label>Add a new author<input name="newByline" maxLength={100} placeholder="Name to display publicly" /></label>
              </>}
              <label className="admin-wide">{section === 'news' ? 'Short summary' : 'Short introduction'}<textarea name="excerpt" defaultValue={data.excerpt} maxLength={320} rows={3} /></label>
              <label>Tags, separated by commas<input name="tags" defaultValue={data.tags?.join(', ')} maxLength={250} /></label>
              <label>Related property path<input name="property" defaultValue={data.property} maxLength={160} placeholder="/properties/example" /></label>
              <label>Cover image<select aria-label="Cover image" name="cover" value={cover} onChange={(event) => setCover(event.target.value)}>
                <option value="">No cover image</option>{images.map((id, index) => <option key={id} value={id}>Image {index + 1}</option>)}
              </select></label>
              <label>Cover image description<input name="coverAlt" defaultValue={data.coverAlt} maxLength={180} /></label>
            </div>
            {cover && <Image className="editorial-admin-thumbnail" src={'/admin/editorial/images/' + cover} alt="Selected cover" width={200} height={125} unoptimized />}
          </section>

          <section className="admin-card">
            <h2>Article content</h2>
            {!readonly && <>
              <div className="editorial-toolbar" role="group" aria-label="Text formatting" onMouseDown={(event) => {
                if (event.target instanceof HTMLButtonElement) event.preventDefault();
              }}>
                <button type="button" aria-pressed={active?.paragraph} onClick={() => editor?.chain().focus().setParagraph().run()}>Paragraph</button>
                <button type="button" aria-pressed={active?.heading} onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}>Heading</button>
                <button type="button" aria-pressed={active?.subheading} onClick={() => editor?.chain().focus().toggleHeading({ level: 3 }).run()}>Subheading</button>
                <button type="button" aria-pressed={active?.bold} onClick={() => editor?.chain().focus().toggleBold().run()}>Bold</button>
                <button type="button" aria-pressed={active?.italic} onClick={() => editor?.chain().focus().toggleItalic().run()}>Italic</button>
                <button type="button" aria-pressed={active?.bullets} onClick={() => editor?.chain().focus().toggleBulletList().run()}>Bullets</button>
                <button type="button" aria-pressed={active?.numbered} onClick={() => editor?.chain().focus().toggleOrderedList().run()}>Numbered list</button>
                <button type="button" aria-pressed={active?.quote} onClick={() => editor?.chain().focus().toggleBlockquote().run()}>Quote</button>
                <button type="button" onClick={() => editor?.chain().focus().undo().run()}>Undo</button>
              </div>
              <details className="editorial-insert"><summary>Add a link or image</summary>
                <div className="admin-fields">
                  <label>Link address<input value={link} onChange={(event) => setLink(event.target.value)} maxLength={600} /></label>
                  <div className="admin-actions"><button type="button" className="button button-outline" onClick={addLink}>Link selected text</button>
                    <button type="button" className="admin-text-button" onClick={() => editor?.chain().focus().extendMarkRange('link').unsetLink().run()}>Remove link</button></div>
                  <label>Image to insert<select value={inlineImage} onChange={(event) => setInlineImage(event.target.value)}>
                    <option value="">Choose an uploaded image</option>{images.map((id, index) => <option key={id} value={id}>Image {index + 1}</option>)}
                  </select></label>
                  <label>Inline image description<input maxLength={180} value={alt} onChange={(event) => setAlt(event.target.value)} /></label>
                  <label>Image caption<input maxLength={300} value={caption} onChange={(event) => setCaption(event.target.value)} /></label>
                </div>
                {inlineImage && <Image className="editorial-admin-thumbnail" src={'/admin/editorial/images/' + inlineImage}
                  alt="Image selected for insertion" width={180} height={110} unoptimized />}
                <button type="button" className="button button-outline" onClick={insertImage} disabled={!images.length}>Insert image</button>
              </details>
            </>}
            {error && <p role="alert" className="admin-error">{error}</p>}
            <EditorContent editor={editor} className="editorial-editor" />
          </section>
          <details className="admin-card">
            <summary>Search engine details</summary>
            <p>Leave these blank to use your article title and summary.</p>
            <div className="admin-fields">
              <label>SEO title<input name="seoTitle" defaultValue={data.seoTitle} maxLength={100} /></label>
              <label>SEO description<textarea name="seoDescription" defaultValue={data.seoDescription} maxLength={220} rows={2} /></label>
            </div>
          </details>
        </fieldset>
        <div className="admin-save">
          {!readonly && <button className="button button-dark" disabled={pending || uploading || !editor}>{pending ? 'Saving…' : 'Save draft'}</button>}
          <Link className="button button-outline" href={ownerEditorialHref(section, item.id) + '/preview'}>Preview saved draft</Link>
          {item.status === 'published' && <p>Customers see the last published version until you publish this draft.</p>}
        </div>
      </>}
    </ActionForm>
  </>;
}
