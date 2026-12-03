-- Counting Sheep scores for the leaderboards: one row per signed-in player per night. Owned by the accounts lane.
-- `night` is the dream's own date (YYYY-MM-DD, the player's local date: everyone with that date dreams the same fences).
-- The row keeps the night's best run (most sheep, then the longest word) and how many tries the night has had; the game
-- server is the only writer, and it writes a run only after checking every word against that night's fences.

create table if not exists dream_scores (
  user_id     text    not null,
  night       text    not null check (night ~ '^\d{4}-\d{2}-\d{2}$'),
  sheep       integer not null default 0 check (sheep >= 0),
  longest     integer not null default 0 check (longest >= 0),
  asleep      boolean not null default false,
  tries       integer not null default 1 check (tries >= 1),
  lang        text    not null default 'en' check (lang in ('en', 'fr')),
  updated_at  bigint  not null,
  primary key (user_id, night)
);

-- The boards read the best runs of a night, a month or all time.
create index if not exists dream_scores_by_night on dream_scores (night, sheep desc, longest desc) where sheep > 0;
create index if not exists dream_scores_by_sheep on dream_scores (sheep desc, longest desc) where sheep > 0;

alter table dream_scores enable row level security;

-- Only the game server reads or writes it: the browser roles get nothing.
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on dream_scores from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on dream_scores from authenticated;
  end if;
end $$;
