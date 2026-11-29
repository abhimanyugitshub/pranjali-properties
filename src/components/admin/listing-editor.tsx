'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { startTransition, useActionState, useState, type FormEvent, type ReactNode } from 'react';
import { changeListingStatus, createListing, saveListing } from '@/app/admin/property-actions';
import { basics, configurationFields, detailsFields, listingFields, privateFields, publicLocationFields,
  type ActionResult, type Field, type FieldValue, type MediaItem, type Status, type Values, type WorkingCopy } from '@/lib/admin/fields';

function inputValue(field: Field, value?: FieldValue) {
  if (field.input === 'lines') return Array.isArray(value) ? value.join('\n') : '';
  if (field.input === 'price' && value !== null && value !== undefined) return String(Number(value) / 100);
  if (field.input === 'datetime-local' && typeof value === 'string') {
    const timestamp = Date.parse(value);
    return Number.isFinite(timestamp) ? new Date(timestamp + 330 * 60_000).toISOString().slice(0, 16) : '';
  }
  return value === null || value === undefined ? '' : String(value);
}

function Inputs({ fields, values = {}, prefix = '' }: { fields: Field[]; values?: Values; prefix?: string }) {
  return <div className="admin-fields">{fields.map((field) => {
    const name = prefix + field.key;
    const value = inputValue(field, values[field.key]);
    if (field.input === 'check') return <label className="admin-check" key={field.key}><input type="checkbox" name={name} defaultChecked={values[field.key] === true} />{field.label}</label>;
    const long = field.input === 'textarea' || field.input === 'lines';
    const number = field.input && ['price','number','decimal'].includes(field.input);
    return <label key={field.key} className={long ? 'admin-wide' : undefined}>
      <span>{field.label}{field.required && <small> Required</small>}</span>
      {field.options ? <select name={name} defaultValue={value} required={field.required}>
        <option value="">{field.required ? 'Choose an option' : 'Leave blank'}</option>
        {field.options.map(([key, label]) => <option value={key} key={key}>{label}</option>)}
      </select> : long ? <textarea name={name} defaultValue={value} maxLength={field.max} rows={4} /> :
        <input type={number ? 'number' : field.input ?? 'text'} name={name} defaultValue={value} required={field.required}
          step={number ? 'any' : undefined} maxLength={field.max} />}
    </label>;
  })}</div>;
}

function ActionForm({ action, children, onChange, className }: {
  action: (state: ActionResult, form: FormData) => Promise<ActionResult>;
  children: (pending: boolean) => ReactNode;
  onChange?: () => void;
  className?: string;
}) {
  const [state, dispatch, pending] = useActionState(action, {});
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => dispatch(data));
  };
  return <form onSubmit={submit} onChange={onChange} className={className} aria-busy={pending}
    onInvalidCapture={(event) => {
      const section = (event.target as HTMLElement).closest('details');
      if (section) section.open = true;
    }}>
    {children(pending)}
    {state.error && <p className="admin-error" role="alert">{state.error}</p>}
  </form>;
}

export function NewListingForm() {
  return <ActionForm action={createListing}>{(pending) => <>
    <Inputs fields={basics} />
    <div className="admin-actions"><button className="button button-dark" disabled={pending}>{pending ? 'Creating…' : 'Create draft'}</button>
      <Link className="button button-outline" href="/admin">Cancel</Link></div>
  </>}</ActionForm>;
}

const kindLabel: Record<string, string> = { photo: 'Photo', 'floor-plan': 'Floor plan', brochure: 'Brochure', document: 'Document' };

export function ListingEditor({ id, copy, details, initialMedia, status }: {
  id: string; copy: WorkingCopy; details: Values; initialMedia: MediaItem[]; status: Status;
}) {
  const [dirty, setDirty] = useState(false);
  const [configurations, setConfigurations] = useState(() => copy.configurations.map((values, key) => ({ values, key })));
  const [nextKey, setNextKey] = useState(configurations.length);
  const [media, setMedia] = useState(initialMedia);
  const archived = status === 'archived';

  function move(index: number, offset: number) {
    const items = [...media];
    [items[index], items[index + offset]] = [items[index + offset], items[index]];
    setMedia(items);
    setDirty(true);
  }

  return <>
    <nav className="admin-filters admin-jump" aria-label="Listing editor sections">
      <a href="#property-details">Details</a><a href="#configurations">Configurations</a>
      <a href="#listing-files">Photos and documents</a><a href="#private-details">Private information</a>
    </nav>
    <ActionForm action={saveListing.bind(null, id, copy.revision)} onChange={() => setDirty(true)} className="admin-editor">
      {(pending) => <>
        <fieldset disabled={archived || pending}>
          <legend className="sr-only">Listing details</legend>
          <section className="admin-card" id="property-details"><h2>Property details</h2>
            <Inputs fields={listingFields} values={copy.listing} />
          </section>
          <section className="admin-card"><h2>Price, amenities and possession</h2>
            <p>Leave unknown details blank. The asking price is the amount customers will see.</p>
            <Inputs fields={detailsFields} values={copy.listing} />
          </section>
          <section className="admin-card" id="configurations">
            <h2>Configurations</h2>
            <p>Add the size and layout for each available option. A single property usually needs one.</p>
            <input type="hidden" name="configuration-count" value={configurations.length} />
            {configurations.map(({ values, key }, index) => <fieldset key={key} className="admin-config">
              <legend>Configuration {index + 1}</legend>
              <Inputs fields={configurationFields} values={values} prefix={'config-' + index + '-'} />
              <button type="button" className="admin-text-button" onClick={() => { setConfigurations(configurations.filter((item) => item.key !== key)); setDirty(true); }}>Remove configuration {index + 1}</button>
            </fieldset>)}
            {configurations.length < 30 && <button type="button" className="button button-outline" onClick={() => {
              setConfigurations([...configurations, { key: nextKey, values: {} }]); setNextKey(nextKey + 1); setDirty(true);
            }}>Add configuration</button>}
          </section>
          <section className="admin-card" id="listing-files"><h2>Photos and documents</h2>
            <p>Files are private by default. Choose which ones can appear to customers, then publish the reviewed draft.</p>
            {!archived && <a className="text-link" href="#upload">Go to file upload</a>}
            {media.length === 0 && <p className="admin-empty-inline">No files have been added to this draft.</p>}
            <ol className="admin-media">{media.map((item, index) => <li key={item.id}>
              <input type="hidden" name="media-id" value={item.id} />
              {item.mime_type.startsWith('image/') && <Image src={'/admin/media/' + item.id} width={88} height={68} alt="" unoptimized />}
              <div><a href={'/admin/media/' + item.id}>{item.label}</a><p>{kindLabel[item.kind]}</p>
                {item.validated ? <label className="admin-check"><input type="checkbox" name={'approve-' + item.id} checked={item.approved}
                  onChange={(event) => { const approved = event.target.checked; setMedia(media.map((file) => file.id === item.id ? { ...file, approved, is_cover: approved && file.is_cover } : file)); }} />
                  Show publicly after publishing<span className="sr-only"> · {item.label}</span></label> : <p>Replace this file with a validated upload to publish it.</p>}
                {item.kind === 'photo' && item.validated && <label className="admin-check"><input type="radio" name="cover" value={item.id}
                  checked={item.is_cover && item.approved} disabled={!item.approved}
                  onChange={() => setMedia(media.map((file) => ({ ...file, is_cover: file.id === item.id })))} />Use as cover<span className="sr-only"> · {item.label}</span></label>}
                <div className="admin-actions">
                  <button type="button" className="admin-text-button" disabled={index === 0} onClick={() => move(index, -1)} aria-label={'Move up ' + item.label}>Move up</button>
                  <button type="button" className="admin-text-button" disabled={index === media.length - 1} onClick={() => move(index, 1)} aria-label={'Move down ' + item.label}>Move down</button>
                  <button type="button" className="admin-text-button" onClick={() => { setMedia(media.filter((file) => file.id !== item.id)); setDirty(true); }} aria-label={'Remove ' + item.label}>Remove</button>
                </div>
              </div>
            </li>)}</ol>
          </section>
          <details className="admin-card"><summary>Public address and map</summary>
            <p>Leave both fields blank to show only the general area. Publishing either field requires your confirmation.</p>
            <Inputs fields={publicLocationFields} values={copy.listing} />
          </details>
          <details className="admin-card admin-private" id="private-details"><summary>Private owner information</summary>
            <p>Only verified owners can see these details. The public preview excludes every field in this section.</p>
            <Inputs fields={privateFields} values={details} />
          </details>
        </fieldset>
        {!archived && <div className="admin-save"><p aria-live="polite">{dirty ? 'You have unsaved edits.' : status === 'published' ? 'The current published version is live.' : 'Changes stay private until you publish.'}</p>
          <button className="button button-dark" disabled={pending}>{pending ? 'Saving…' : 'Save draft'}</button>
          {dirty ? <span>Save to review your latest edits.</span> : <Link href={'/admin/properties/' + id + '/preview'} className="button button-outline">Review draft</Link>}
        </div>}
      </>}
    </ActionForm>
    {!archived && <UploadForm id={id} revision={copy.revision} disabled={dirty || media.length >= 60} />}
    {!archived && <section className="admin-card">
      <h2>Listing status</h2>
      <p>Unpublishing hides the live listing immediately. Archiving closes this listing to further edits.</p>
      <div className="admin-status-actions">
        {status === 'published' && <StatusForm id={id} revision={copy.revision} action="unpublished" label="Unpublish listing" disabled={dirty} />}
        <StatusForm id={id} revision={copy.revision} action="archived" label="Archive listing" disabled={dirty} />
      </div>
    </section>}
    {archived && <Link href={'/admin/properties/' + id + '/preview'} className="button button-outline">Review archived draft</Link>}
  </>;
}

export function StatusForm({ id, revision, action, label, location, disabled }: {
  id: string; revision: number; action: 'published' | 'unpublished' | 'archived'; label: string; location?: boolean; disabled?: boolean;
}) {
  return <ActionForm action={changeListingStatus.bind(null, id, revision, action)}>{(pending) => <>
    <label className="admin-check"><input type="checkbox" name="confirm-action" required disabled={disabled} />
      {action === 'published' ? 'I reviewed this draft and am ready to publish it.' : action === 'unpublished' ? 'I want to hide this listing from customers.' : 'I want to archive this listing and close it to editing.'}
    </label>
    {location && <label className="admin-check"><input type="checkbox" name="confirm-location" required />I approve showing the address or map label in this preview.</label>}
    <button className={'button ' + (action === 'published' ? 'button-dark' : 'button-outline')} disabled={pending || disabled}>{pending ? 'Saving…' : label}</button>
  </>}</ActionForm>;
}

function UploadForm({ id, revision, disabled }: { id: string; revision: number; disabled: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/admin/media/upload', { method: 'POST', body: data });
      const result = await response.json();
      if (!response.ok) setError(result.error ?? 'The upload failed.');
      else router.push('/admin/properties/' + id + '/edit?notice=uploaded#upload');
    } catch { setError('The upload could not be confirmed. Reload the draft before trying again.'); }
    finally { setBusy(false); }
  }
  return <section className="admin-card" id="upload">
    <h2>Upload a file</h2>
    <p>JPEG, PNG, WebP or PDF, up to 4 MiB. Photos must be images and brochures must be PDF.</p>
    {disabled && <p>Save your edits first. Each listing can hold up to 60 files.</p>}
    <form onSubmit={upload} aria-busy={busy}>
      <fieldset disabled={disabled || busy}>
        <legend className="sr-only">File upload</legend>
        <input type="hidden" name="propertyId" value={id} />
        <input type="hidden" name="revision" value={revision} />
        <div className="admin-fields">
          <label>File type<select name="kind">{Object.entries(kindLabel).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          <label>File label<input name="label" maxLength={160} required /></label>
          <label className="admin-wide">Choose file<input type="file" name="file" accept="image/jpeg,image/png,image/webp,application/pdf" required /></label>
        </div>
        <button className="button button-outline">{busy ? 'Uploading…' : 'Upload as private'}</button>
      </fieldset>
      {error && <p role="alert" className="admin-error">{error}</p>}
    </form>
  </section>;
}
