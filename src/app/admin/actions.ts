'use server';

import { redirect } from 'next/navigation';
import { ownerSupabase } from '@/lib/supabase/clients';
import { ownerPhase } from '@/lib/supabase/owner';

type Message = { error?: string };
type Enrollment = Message & { factorId?: string; secret?: string };

export async function signInOwner(_state: Message, form: FormData): Promise<Message> {
  const email = form.get('email');
  const password = form.get('password');
  if (typeof email !== 'string' || !email.trim() || email.length > 254 || typeof password !== 'string' || !password || password.length > 256) {
    return { error: 'Enter a valid email address and password.' };
  }

  const client = await ownerSupabase();
  if (!client) return { error: 'Owner sign-in is unavailable.' };
  const { error } = await client.auth.signInWithPassword({ email: email.trim(), password });
  if (error) return { error: 'Unable to sign in. Check your credentials and try again.' };

  const phase = await ownerPhase(client);
  if (phase === 'verified') redirect('/admin');
  if (phase === 'needs-mfa') redirect('/admin/mfa');
  await client.auth.signOut({ scope: 'local' });
  return { error: 'Unable to sign in. Check your credentials and try again.' };
}

export async function enrollOwnerMfa(): Promise<Enrollment> {
  const client = await ownerSupabase();
  if (!client || await ownerPhase(client) !== 'needs-mfa') redirect('/admin/login');
  const { data: factors, error: listingError } = await client.auth.mfa.listFactors();
  if (listingError || !factors) return { error: 'Could not load verification methods.' };
  if (factors.totp.length) return { error: 'A verification method is already set up. Reload this page to use it.' };

  for (const factor of factors.all) {
    if (factor.factor_type === 'totp' && factor.status === 'unverified') {
      const { error } = await client.auth.mfa.unenroll({ factorId: factor.id });
      if (error) return { error: 'Could not restart setup. Try again shortly.' };
    }
  }

  const { data, error } = await client.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Pranjali Properties' });
  if (error || !data) return { error: 'Could not begin verification setup. Try again shortly.' };
  return { factorId: data.id, secret: data.totp.secret };
}

export async function confirmOwnerMfa(_state: Message, form: FormData): Promise<Message> {
  const factorId = form.get('factorId');
  const code = form.get('code');
  if (typeof factorId !== 'string' || !/^[0-9a-f-]{36}$/.test(factorId) || typeof code !== 'string' || !/^\d{6}$/.test(code.trim())) {
    return { error: 'Enter the six-digit code from your authenticator.' };
  }
  const client = await ownerSupabase();
  if (!client || await ownerPhase(client) !== 'needs-mfa') redirect('/admin/login');
  const { error } = await client.auth.mfa.challengeAndVerify({ factorId, code: code.trim() });
  if (error) return { error: 'That code could not be verified. Try the next code from your authenticator.' };
  redirect('/admin');
}

export async function signOutOwner() {
  const client = await ownerSupabase();
  if (client) await client.auth.signOut({ scope: 'local' });
  redirect('/admin/login');
}
