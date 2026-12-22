-- PostgREST returns at most 1000 rows, while an MP has almost 6000 votes. The
-- profile therefore counted an arbitrary sixth of them. Aggregate in the
-- database and page the list.

create or replace function public.mp_votes_base(p_term integer, p_mp_id integer)
returns table(voting_id bigint, voting_date timestamptz, vote text, club_line text)
language sql stable set search_path = 'public' as $fn$
  select v.voting_id::bigint, g.date::timestamptz, v.vote::text,
    case when c.yes + c.no + c.abstain = 0 or c.yes is null then null
         when c.yes >= c.no and c.yes >= c.abstain then 'YES'
         when c.no >= c.abstain then 'NO' else 'ABSTAIN' end
  from votes v
  join votings g on g.id = v.voting_id
  -- The club at the time of the vote, not the MP's current one.
  left join voting_by_club_mv c on c.voting_id = v.voting_id and c.club_short = v.club_ref
  where v.term = p_term and v.mp_id = p_mp_id
$fn$;

create or replace function public.mp_vote_totals(p_term integer, p_mp_id integer)
returns table(yes bigint, no bigint, abstain bigint, absent bigint, total bigint, dissent bigint)
language sql stable set search_path = 'public' as $fn$
  select count(*) filter (where vote = 'YES'), count(*) filter (where vote = 'NO'),
    count(*) filter (where vote = 'ABSTAIN'), count(*) filter (where vote = 'ABSENT'), count(*),
    count(*) filter (where vote in ('YES','NO','ABSTAIN') and club_line <> vote)
  from public.mp_votes_base(p_term, p_mp_id)
$fn$;

create or replace function public.mp_vote_rows(
  p_term integer, p_mp_id integer, p_dissent boolean default false, p_limit integer default 30, p_offset integer default 0)
returns table(id bigint, voting_number integer, date timestamptz, title text, topic text, description text, short_title text,
  yes integer, no integer, abstain integer, majority_votes integer, motion_polarity text, kind text,
  print_number text, print_title text, vote text, club_line text)
language sql stable set search_path = 'public' as $fn$
  with page as (
    select b.* from public.mp_votes_base(p_term, p_mp_id) b
    where not p_dissent or (b.vote in ('YES','NO','ABSTAIN') and b.club_line <> b.vote)
    order by b.voting_date desc, b.voting_id desc
    limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0)
  )
  select l.id::bigint, l.voting_number::integer, l.date::timestamptz, l.title::text, l.topic::text, l.description::text, l.short_title::text,
    l.yes::integer, l.no::integer, l.abstain::integer, l.majority_votes::integer, l.motion_polarity::text, l.kind::text,
    l.print_number::text, l.print_title::text, p.vote, p.club_line
  from page p join public.voting_list_v l on l.id = p.voting_id
  order by p.voting_date desc, p.voting_id desc
$fn$;

grant execute on function public.mp_votes_base(integer, integer), public.mp_vote_totals(integer, integer),
  public.mp_vote_rows(integer, integer, boolean, integer, integer) to anon, authenticated, service_role;
notify pgrst, 'reload schema';
