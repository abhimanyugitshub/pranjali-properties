import { redirect } from 'next/navigation';
import { ownerSupabase } from '@/lib/supabase/clients';
import { ownerPhase } from '@/lib/supabase/owner';
import { OwnerLoginForm } from '../owner-forms';

export default async function OwnerLogin() {
  const client = await ownerSupabase();
  if (client) {
    const phase = await ownerPhase(client);
    if (phase === 'verified') redirect('/admin');
    if (phase === 'needs-mfa') redirect('/admin/mfa');
  }

  return (
    <div className="owner-panel">
      <h1>Owner sign-in</h1>
      {client ? <OwnerLoginForm /> : <p>Owner sign-in is unavailable in this preview.</p>}
    </div>
  );
}
