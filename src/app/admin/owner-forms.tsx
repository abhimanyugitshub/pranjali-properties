'use client';

import { useActionState } from 'react';
import { confirmOwnerMfa, enrollOwnerMfa, signInOwner } from './actions';

export function OwnerLoginForm() {
  const [state, action, pending] = useActionState(signInOwner, {});

  return (
    <form className="owner-form" action={action}>
      <div className="catalogue-field"><label htmlFor="owner-email">Owner email</label><input id="owner-email" type="email" name="email" autoComplete="username" maxLength={254} required /></div>
      <div className="catalogue-field"><label htmlFor="owner-password">Password</label><input id="owner-password" type="password" name="password" autoComplete="current-password" maxLength={256} required /></div>
      {state.error && <p className="owner-error" role="alert">{state.error}</p>}
      <button className="button button-dark" type="submit" disabled={pending}>{pending ? 'Signing in…' : 'Sign in'}</button>
    </form>
  );
}

export function OwnerMfaForm({ factors }: { factors: { id: string; label: string }[] }) {
  const [enrollment, start, starting] = useActionState(enrollOwnerMfa, {});
  const [verification, check, checking] = useActionState(confirmOwnerMfa, {});
  const methods = enrollment.factorId ? [{ id: enrollment.factorId, label: 'New authenticator' }] : factors;

  if (!methods.length) return (
    <form className="owner-form" action={start}>
      <p>Set up an authenticator app to keep your owner account secure.</p>
      {enrollment.error && <p className="owner-error" role="alert">{enrollment.error}</p>}
      <button className="button button-dark" type="submit" disabled={starting}>{starting ? 'Setting up…' : 'Set up authenticator'}</button>
    </form>
  );

  return (
    <form className="owner-form" action={check}>
      {enrollment.secret && <div><p>In your authenticator, add a time-based account with this setup key.</p><code className="owner-setup-key">{enrollment.secret}</code></div>}
      {methods.length === 1 ? <input type="hidden" name="factorId" value={methods[0].id} /> : <div className="catalogue-field"><label htmlFor="owner-factor">Authenticator</label><select id="owner-factor" name="factorId">{methods.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}</select></div>}
      <div className="catalogue-field"><label htmlFor="owner-code">Six-digit code</label><input id="owner-code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required /></div>
      {verification.error && <p className="owner-error" role="alert">{verification.error}</p>}
      <button className="button button-dark" type="submit" disabled={checking}>{checking ? 'Verifying…' : 'Verify code'}</button>
    </form>
  );
}
