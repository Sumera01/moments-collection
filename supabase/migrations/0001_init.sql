-- Moments Collection: schema, row level security and storage policies.
-- Run once in the Supabase SQL editor (or `supabase db push`).

-- ── Administrators ──────────────────────────────────────────────────────────
-- Signing in is not enough: the user must also be listed here.
create table public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);
alter table public.admins enable row level security;  -- no policies: invisible to clients

create function public.is_admin()
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.admins where user_id = (select auth.uid())) $$;

-- ── Photos ──────────────────────────────────────────────────────────────────
create sequence public.photos_sort_seq;

create table public.photos (
  id              uuid primary key default gen_random_uuid(),
  caption         text not null default '' check (char_length(caption) <= 200),
  -- the *_url columns hold object paths in the private "photos" bucket;
  -- the app exchanges them for short-lived signed URLs
  original_url    text not null,
  thumbnail_url   text not null,
  display_url     text not null,
  status          text not null default 'draft'
                    check (status in ('uploading', 'failed', 'draft', 'published')),
  sort_order      bigint not null default nextval('public.photos_sort_seq'),
  content_hash    text,
  perceptual_hash text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index photos_viewer_idx on public.photos (status, sort_order);

create function public.touch_updated_at()
returns trigger language plpgsql set search_path = ''
as $$ begin new.updated_at = now(); return new; end $$;

create trigger photos_touch before update on public.photos
for each row execute function public.touch_updated_at();

alter table public.photos enable row level security;

create policy "anyone reads published photos" on public.photos
  for select to anon, authenticated using (status = 'published');

create policy "admins manage photos" on public.photos
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

grant select on public.photos to anon;
grant select, insert, update, delete on public.photos to authenticated;
grant usage on sequence public.photos_sort_seq to authenticated;

-- Saves a new order in one statement. Runs with the caller's rights, so RLS applies.
create function public.reorder_photos(ids uuid[])
returns void language sql security invoker set search_path = ''
as $$
  update public.photos p set sort_order = t.ord
  from unnest(ids) with ordinality as t (id, ord)
  where p.id = t.id
$$;
revoke execute on function public.reorder_photos(uuid[]) from public, anon;
grant execute on function public.reorder_photos(uuid[]) to authenticated;

-- ── Storage ─────────────────────────────────────────────────────────────────
-- Private bucket: photos/{originals,thumbnails,optimized}/
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create policy "admins manage photo files" on storage.objects
  for all to authenticated
  using (bucket_id = 'photos' and public.is_admin())
  with check (bucket_id = 'photos' and public.is_admin());

-- Visitors can open only the small and display sizes of published photos.
-- Originals are never readable without an admin session.
create policy "anyone views published photo files" on storage.objects
  for select to anon, authenticated
  using (
    bucket_id = 'photos'
    and exists (
      select 1 from public.photos p
      where p.status = 'published'
        and (p.thumbnail_url = objects.name or p.display_url = objects.name)
    )
  );
