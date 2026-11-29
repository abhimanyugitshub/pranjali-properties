import 'server-only';
import { redirect } from 'next/navigation';
import { ownerSupabase } from './clients';

type OwnerClient = NonNullable<Awaited<ReturnType<typeof ownerSupabase>>>;

export async function ownerAccess(client: OwnerClient) {
  const { data: { user }, error } = await client.auth.getUser();
  if (error || !user) return { phase: 'signed-out' } as const;
  const membership = await client.rpc('has_owner_membership');
  if (membership.error || membership.data !== true) return { phase: 'denied' } as const;
  const owner = await client.rpc('is_owner');
  return !owner.error && owner.data === true ? { phase: 'verified', userId: user.id } as const : { phase: 'needs-mfa' } as const;
}

export async function ownerPhase(client: OwnerClient) {
  return (await ownerAccess(client)).phase;
}

export async function requireOwner() {
  const client = await ownerSupabase();
  if (!client) redirect('/admin/login');
  const phase = await ownerPhase(client);
  if (phase === 'needs-mfa') redirect('/admin/mfa');
  if (phase !== 'verified') redirect('/admin/login');
  return client;
}
