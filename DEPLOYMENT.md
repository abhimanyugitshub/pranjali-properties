# Supabase setup and deployment

## Application environment

Run with Node.js 22 or newer. Copy `.env.example` to `.env.local` for development. Set deployment variables in the hosting dashboard, using a separate Supabase project for development or staging. Next.js reads these server-side.

| Variable | Value |
| --- | --- |
| `SUPABASE_URL` | Supabase Project URL from **Connect**, or `http://127.0.0.1:54321` for the local stack. |
| `SUPABASE_PUBLISHABLE_KEY` | The project’s publishable key from **Connect**. Legacy `anon` JWTs are accepted for older local stacks. |
| `SUPABASE_SECRET_KEY` | Server-only key from **Settings → API Keys**. The local legacy service-role key also works. Required for property file delivery, validated uploads and cleanup. Never prefix it with `NEXT_PUBLIC_`. |
| `SUPABASE_REQUIRED` | Set `1` for all connected deployments. An unconfigured local preview can leave the connection pair blank and use `0`. A partial configuration fails closed. |
| `APP_ORIGIN` | Exact origin visitors use. Use `http://127.0.0.1:3000` for local `npm run dev` or the deployment’s HTTPS origin on the host. It controls upload origin validation and secure-cookie settings. |

Use the publishable key for ordinary catalogue and owner operations. Set the secret in the deployment's private server environment or local `.env.local`. This key is elevated and must stay private. `.env.local` is ignored by Git. [Supabase API keys](https://supabase.com/docs/guides/getting-started/api-keys)

## Local development

1. Install and start Docker Desktop. From the repository, run `npm ci` and `npx supabase start`. The checked-in project configuration starts PostgreSQL, Auth and Storage on loopback and applies pending migrations to a new local stack. On an existing local stack use `npx supabase migration up --local` to apply pending migrations.
2. Run `npx supabase status` and use the **Project URL**, **Publishable** key and **Secret** key from that local stack for `.env.local`. Set `SUPABASE_REQUIRED=1` and `APP_ORIGIN=http://127.0.0.1:3000`.
3. Run `npm run dev`. The catalogue starts empty. To test a real owner login, open local Studio at `http://127.0.0.1:54323` and follow the owner account steps below using local-only credentials.

`npm run test:db` uses a disposable embedded PostgreSQL database, with no credentials or Docker. `npm run test:e2e` runs the public, design fixture, and backend fixture suites. Use `PLAYWRIGHT_CHANNEL=msedge` for an existing Microsoft Edge installation, or install Chromium with `npx playwright install chromium`. Run the public test target without real Supabase credentials. [Supabase local development](https://supabase.com/docs/guides/local-development)

### Full-stack verification on local Supabase

This suite temporarily creates synthetic Auth users, a property and a Storage object in the default loopback project. It deletes the test records and object. Use a disposable local stack dedicated to this test. The terminal test runner uses its local admin key for user provisioning and to exercise the server-only file workflow.

1. Start the local stack and apply the migrations as above. Use the standard `supabase_db_pranjali-properties` container.
2. In a temporary terminal session set `TEST_SUPABASE_URL=http://127.0.0.1:54321`, `TEST_SUPABASE_PUBLISHABLE_KEY` to the local publishable key, `TEST_SUPABASE_ADMIN_KEY` to the **local** secret or legacy service-role key, and `TEST_SUPABASE_CONFIRM_DISPOSABLE=1`.
3. Run `npm run test:supabase`. Close the terminal or clear the test variables when finished. The suite verifies signup, TOTP, RLS, direct uploads and signed URL denial, and server-only file access. For an isolated native CLI stack, set `TEST_SUPABASE_CLI` to its executable and run the test with the disposable project as the working directory.

## Owner-managed hosted setup

1. Sign in to Supabase and create a project under the business’s organisation. Save the database password in the business password manager. Keep a separate project for staging if you need to verify a release before connecting production.
2. In the project Dashboard, open **Connect** and copy the **Project URL** and **Publishable key**. Set those values in `.env.local` if you are connecting a staging project locally, or in Vercel’s environment settings for that deployment. Set `SUPABASE_REQUIRED=1` and the exact HTTPS `APP_ORIGIN` when deployed. Use the publishable key for the app.
3. In the repository run `npx supabase@3.4.0 login`, then `npx supabase@3.4.0 link --project-ref <project-ref>`. Confirm the ref matches the business project. Run `npx supabase@3.4.0 db push --remote --dry-run --skip-vault`. Phase 4 should show only `20261129000100_owner_dashboard.sql` pending on the existing business project. Apply only after explicit approval. Keep `private` out of the hosted Data API’s exposed schemas. Coordinate the approved migration and app rollout because property files will rely on the updated delivery routes and server key. [Supabase environment management](https://supabase.com/docs/guides/deployment/managing-environments)
4. In **Authentication → Sign In / Providers**, keep Email enabled. Turn off **Allow new users to sign up** and **Allow anonymous sign-ins**. Leave email confirmations on. Verify TOTP MFA enrollment and verification are enabled. In **Authentication → URL Configuration**, set the exact site URL. [Auth configuration](https://supabase.com/docs/guides/auth/general-configuration) · [TOTP MFA](https://supabase.com/docs/guides/auth/auth-mfa/totp)
5. In **Authentication → Users**, choose **Add user → Create new user** for each of the two owners. Enter their verified email addresses, set distinct generated passwords, and confirm the accounts after verifying who controls each address. Transfer passwords privately with the business password manager. Copy the two user UUIDs from the Users list.
6. In the project **SQL Editor**, replace the two placeholders with the actual Auth user UUIDs and run the following. The database will reject UUIDs that do not belong to Auth users.

   ```sql
   insert into private.owners (user_id) values
     ('FIRST_OWNER_AUTH_UUID'::uuid),
     ('SECOND_OWNER_AUTH_UUID'::uuid);
   ```

7. Each owner opens `/admin/login`, signs in with their own credentials and chooses **Set up authenticator**. In their authenticator app they enter the setup key as a time-based account and enter its six-digit code on the website. Verify both owners can reach **Property listings**, can sign out, and must provide a TOTP code on their next sign-in. In a signed-out browser verify `/admin` redirects to sign-in and the catalogue is empty.

Keep Supabase and hosting access with the business. Before public launch, verify backups, restoration and monitoring. Obtain approval before public deployment or paid services.

## Editorial rollout

The editorial feature requires `20261205000100_editorial.sql` after the prior migrations. Review the local test results and migration SHA-256, then separately authorise any hosted migration or deployment. The migration creates a private `editorial-media` bucket and seeds no content. Use the existing server-only `SUPABASE_SECRET_KEY` for image upload and serving. Set `APP_ORIGIN` to the exact HTTPS site origin for canonical URLs, Open Graph and the sitemap. Keep preview environments on a separate Supabase project.

Owners can open **Manage News** or **Manage Blogs** from `/admin`. Create a draft, upload any images, choose a cover or insert an image with a caption, and save the draft. Open **Preview saved draft**, then confirm publication. Blog author names entered on a save become available in later drafts. Published articles use their original publication date. Republishing updates the sitemap modification date. Unpublish to temporarily hide an article, or archive to close it to editing.
