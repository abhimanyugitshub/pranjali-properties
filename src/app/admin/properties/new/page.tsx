import Link from 'next/link';
import { NewListingForm } from '@/components/admin/listing-editor';
import { requireOwner } from '@/lib/supabase/owner';

export default async function NewListingPage() {
  await requireOwner();
  return <div className="admin-workspace">
    <Link href="/admin" className="text-link">Back to listings</Link>
    <header className="admin-heading"><h1>Add a property</h1><p>Start with four details. You can add the rest before publishing.</p></header>
    <div className="admin-card"><NewListingForm /></div>
  </div>;
}
