-- Run once in Supabase → SQL Editor.
create table if not exists public.app_data (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  data       jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.app_data enable row level security;
create policy "own row only" on public.app_data for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Private bucket for uploaded study materials (one folder per user).
insert into storage.buckets (id, name, public) values ('materials', 'materials', false) on conflict do nothing;
create policy "own files only" on storage.objects for all to authenticated
  using (bucket_id = 'materials' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'materials' and (storage.foldername(name))[1] = auth.uid()::text);
