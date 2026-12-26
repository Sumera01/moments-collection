# Moments Collection

A mobile-only 3D photo archive. Visitors with the link see a wall of photographs seen through a lens. You add and manage photographs at `/upload` and `/admin`.

React, TypeScript, Vite, Three.js (React Three Fiber), Tailwind, Supabase, Vercel.

## 1. Run it on your computer
    npm install
    npm run dev            # open the "Network" address on your phone (same Wi-Fi)

Until Supabase is connected, the viewer shows 30 generated sample photos (add `?n=300` to the address to test 300). `/upload` and `/admin` ask you to connect Supabase first.

## 2. Set up Supabase (about 10 minutes)
1. Create a project at supabase.com.
2. **SQL Editor**: paste and run `supabase/migrations/0001_init.sql`. This creates the `photos` table, the private `photos` storage bucket, and all security rules.
3. **Authentication > Users > Add user**: create your own email and password. In **Authentication > Providers > Email**, turn off "Allow new users to sign up" so nobody else can register.
4. **SQL Editor**: edit the email in `supabase/add_admin.sql` to yours and run it. Only users listed in the `admins` table can upload, edit or delete.
5. **Project Settings > API**: copy the Project URL and the `anon` (publishable) key.
6. Copy `.env.example` to `.env` and paste both values. Never use the `service_role` key anywhere in this project.
7. Restart `npm run dev`, open `/admin`, sign in, then go to `/upload`.

## 3. Deploy on Vercel
1. Put this folder in a GitHub repository (`.env` is git-ignored).
2. In Vercel: New Project, import the repository. Framework (Vite) and settings are read from `vercel.json`.
3. Add the two environment variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`, then deploy.
4. Share the Vercel address. Anyone with it can view; the site sends `noindex` headers and `robots.txt` blocks search engines.

## How privacy works
- Visitors need no login but can only read photos with status `published`, and only their thumbnail and display images. Originals are readable by admins only.
- The storage bucket is private. The viewer receives signed links that expire after 24 hours.
- Uploading, editing, publishing and deleting need a signed-in user who is in the `admins` table, enforced by Postgres row level security and storage policies, not by the web page.

## Uploading
Photos must be square, at least 1080 x 1080, JPEG/PNG/WebP, up to 10 MB. The browser keeps the original untouched and also makes a 256 px thumbnail and a 1600 px display copy (WebP, or JPEG on Safari). Exact and near-duplicate photos are flagged before upload. Failed uploads show a Retry button and appear under "Failed" in the admin.

## Admin
Counts and filters, caption search, edit captions, replace a photo, publish/unpublish, reorder (move buttons), multi-select with bulk publish, unpublish and delete. Delete removes the three storage files and then the database row, and asks for confirmation.

## Gestures (viewer)
| Gesture | Wall | Opened photo |
|---|---|---|
| Drag / flick | move with momentum, settles on a photo | swipe left/right: next/previous; swipe down: close |
| Pinch | strengthen or weaken the lens | pinch in: close |
| Tap | open that photo | tap outside: close |

## Structure
    src/components/3d/      Scene, LensField, lensShader, FocusedPhoto, atlas
    src/components/viewer/  Caption, ViewerControls, LoadingScreen, Fallback
    src/components/admin/   AuthGate, PhotoUploader, PhotoManager, PhotoEditor, AdminDashboard
    src/hooks/              usePhotoData, useCameraControls, usePhotoFocus
    src/lib/                supabase, photos, images, signedUrls, lens, rig
    supabase/               migrations/0001_init.sql, add_admin.sql

## Performance notes
- The whole wall is one full-screen shader pass; all thumbnails share one texture (one draw call).
- Large images load only for the opened photo and are disposed after.
- Pixel ratio is capped at 1.75 and drops automatically if frame rate falls.
- Without WebGL the site falls back to a simple scrolling list.

## Known limits
- The thumbnail texture holds up to about 1,000 photos (4096 px atlas, 128 px cells).
- Reordering uses move buttons, not drag and drop.
- Not yet tested against a live Supabase project or a real phone. Run through section 2 once and tell me what breaks.
