import { redirect } from 'next/navigation';
import { ownerSupabase } from '@/lib/supabase/clients';
import { ownerPhase } from '@/lib/supabase/owner';
import { OwnerMfaForm } from '../owner-forms';
import { signOutOwner } from '../actions';

export default async function OwnerMfa() {
  const client = await ownerSupabase();
  if (!client) redirect('/admin/login');
  const phase = await ownerPhase(client);
  if (phase === 'verified') redirect('/admin');
  if (phase !== 'needs-mfa') redirect('/admin/login');
  const { data, error } = await client.auth.mfa.listFactors();

  return (
    <div className="owner-panel">
      <h1>Verify your sign-in</h1>
      {error ? <p>Verification methods are temporarily unavailable. Reload the page to try again.</p> :
        <OwnerMfaForm factors={(data?.totp ?? []).map((factor, index) => ({ id: factor.id, label: factor.friendly_name || `Authenticator ${index + 1}` }))} />}
      <form action={signOutOwner}><button className="button button-outline" type="submit">Sign out</button></form>
    </div>
  );
}
