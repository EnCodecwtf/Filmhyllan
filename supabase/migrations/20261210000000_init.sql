-- Filmhyllan: databas
-- films      = varje användares egen samling (bara ägaren ser sina rader)
-- ean_catalog = gemensam katalog streckkod -> film, växer när användare lägger till filmer
-- profiles   = om användaren har köpt fullversionen (sätts bara av servern)

create table public.profiles (
  user_id uuid primary key references auth.users on delete cascade,
  is_pro boolean not null default false,
  pro_since timestamptz,
  created_at timestamptz not null default now()
);

create table public.films (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null check (length(title) between 1 and 300),
  year int check (year between 1880 and 2100),
  format text not null default 'DVD' check (format in ('DVD','Blu-ray','UHD')),
  eans text[] not null default '{}',
  imdb_id text check (imdb_id ~ '^tt[0-9]{5,10}$'),
  tmdb_id int,
  poster_path text,
  digital boolean not null default false,
  note text not null default '' check (length(note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index films_user on public.films(user_id);
create index films_eans on public.films using gin(eans);

create table public.ean_catalog (
  ean text primary key check (ean ~ '^[0-9]{8}$|^[0-9]{13}$'),
  title text not null,
  year int,
  format text,
  imdb_id text,
  tmdb_id int,
  poster_path text,
  source text not null,              -- 'user', 'ean-search', ...
  confirmations int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.films enable row level security;
alter table public.ean_catalog enable row level security;

create policy "egen profil läses" on public.profiles for select using (user_id = auth.uid());
create policy "egna filmer läses" on public.films for select using (user_id = auth.uid());
create policy "egna filmer läggs till" on public.films for insert with check (user_id = auth.uid());
create policy "egna filmer ändras" on public.films for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "egna filmer tas bort" on public.films for delete using (user_id = auth.uid());
-- ean_catalog: ingen direkt åtkomst från appen, bara via serverfunktionerna nedan.

-- Ny användare får en profil automatiskt
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin insert into public.profiles(user_id) values (new.id); return new; end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Gratisversionen: högst 50 filmer. Kontrolleras i databasen så det inte går att fuska.
create function public.check_free_limit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not coalesce((select is_pro from profiles where user_id = new.user_id), false)
     and (select count(*) from films where user_id = new.user_id) >= 50 then
    raise exception 'FREE_LIMIT' using hint = 'Gratisversionen rymmer 50 filmer';
  end if;
  return new;
end $$;
create trigger films_free_limit before insert on public.films
  for each row execute function public.check_free_limit();

create function public.touch() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
create trigger films_touch before update on public.films for each row execute function public.touch();

-- När en användare sparar en film med streckkod lär sig katalogen kopplingen.
-- Första kopplingen vinner; samma koppling igen räknas som en bekräftelse.
create function public.contribute_ean(p_ean text, p_title text, p_year int, p_format text,
  p_imdb_id text, p_tmdb_id int, p_poster_path text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if p_ean !~ '^[0-9]{8}$|^[0-9]{13}$' then return; end if;
  insert into ean_catalog(ean,title,year,format,imdb_id,tmdb_id,poster_path,source)
    values (p_ean,p_title,p_year,p_format,p_imdb_id,p_tmdb_id,p_poster_path,'user')
  on conflict (ean) do update set
    confirmations = ean_catalog.confirmations + case when lower(ean_catalog.title)=lower(excluded.title) then 1 else 0 end,
    imdb_id = coalesce(ean_catalog.imdb_id, excluded.imdb_id),
    tmdb_id = coalesce(ean_catalog.tmdb_id, excluded.tmdb_id),
    poster_path = coalesce(ean_catalog.poster_path, excluded.poster_path),
    updated_at = now();
end $$;
revoke all on function public.contribute_ean from public, anon;
grant execute on function public.contribute_ean to authenticated;
