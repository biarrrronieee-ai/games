create table if not exists public.player_stats (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default 'Player',
  xp integer not null default 0 check (xp >= 0),
  level integer not null default 1 check (level >= 1),
  tier text not null default 'Bronze',
  best_score integer not null default 0 check (best_score between 0 and 1000),
  updated_at timestamptz not null default now()
);

alter table public.player_stats enable row level security;

drop policy if exists "Leaderboard is readable by everyone" on public.player_stats;
create policy "Leaderboard is readable by everyone"
  on public.player_stats for select
  using (true);

create or replace function public.submit_challenge(p_score integer, p_display_name text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_name text;
  v_stats public.player_stats;
begin
  if v_user_id is null then
    raise exception 'Sign in is required to save a score';
  end if;

  if p_score is null or p_score < 0 or p_score > 1000 then
    raise exception 'Score must be between 0 and 1000';
  end if;

  v_name := left(coalesce(nullif(btrim(p_display_name), ''), 'Player'), 24);

  insert into public.player_stats (user_id, display_name, xp, level, tier, best_score)
  values (
    v_user_id,
    v_name,
    p_score,
    (p_score / 500) + 1,
    case
      when p_score >= 900 then 'Diamond'
      when p_score >= 750 then 'Platinum'
      when p_score >= 600 then 'Gold'
      when p_score >= 400 then 'Silver'
      else 'Bronze'
    end,
    p_score
  )
  on conflict (user_id) do update set
    display_name = excluded.display_name,
    xp = player_stats.xp + excluded.xp,
    level = ((player_stats.xp + excluded.xp) / 500) + 1,
    best_score = greatest(player_stats.best_score, excluded.best_score),
    tier = case
      when greatest(player_stats.best_score, excluded.best_score) >= 900 then 'Diamond'
      when greatest(player_stats.best_score, excluded.best_score) >= 750 then 'Platinum'
      when greatest(player_stats.best_score, excluded.best_score) >= 600 then 'Gold'
      when greatest(player_stats.best_score, excluded.best_score) >= 400 then 'Silver'
      else 'Bronze'
    end,
    updated_at = now()
  returning * into v_stats;

  return to_jsonb(v_stats);
end;
$$;

revoke all on function public.submit_challenge(integer, text) from public;
grant execute on function public.submit_challenge(integer, text) to authenticated;

grant select on public.player_stats to anon, authenticated;
