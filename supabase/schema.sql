-- Supabase (PostgreSQL) schema for Mood-Based Movie Recommendation System
-- Run this entire script in your Supabase Dashboard -> SQL Editor

-- 1. Users table
create table if not exists public.users (
  user_id bigserial primary key,
  username varchar(80) not null,
  email varchar(255) not null unique,
  password varchar(255) not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_users_email on public.users (email);

-- 2. Mood History table
create table if not exists public.user_mood_history (
  id bigserial primary key,
  user_id bigint not null references public.users (user_id) on delete cascade,
  mood varchar(32) not null,
  input_type varchar(16) not null check (input_type in ('text', 'voice', 'face', 'quick')),
  detected_at timestamptz not null default now()
);

create index if not exists idx_mood_history_user_time
  on public.user_mood_history (user_id, detected_at desc);

-- 3. Favorites table
create table if not exists public.user_favorites (
  id bigserial primary key,
  user_id bigint not null references public.users (user_id) on delete cascade,
  tmdb_movie_id bigint not null,
  movie_title varchar(255) not null,
  movie_poster text,
  mood_tag varchar(32) default 'Unknown',
  overview text,
  vote_average numeric(4, 2),
  year varchar(10),
  saved_at timestamptz not null default now(),
  unique (user_id, tmdb_movie_id)
);

create index if not exists idx_favorites_user_time
  on public.user_favorites (user_id, saved_at desc);

-- Enable Row Level Security (server uses SUPABASE_SERVICE_ROLE_KEY so anon keys stay locked down)
alter table public.users enable row level security;
alter table public.user_mood_history enable row level security;
alter table public.user_favorites enable row level security;
