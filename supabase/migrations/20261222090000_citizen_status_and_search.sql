-- One legislative status per process, readable voting rows, and a search
-- that understands Polish inflection.
--
-- 1. process_status_v: where a case is NOW. `processes.passed` only says the
--    Sejm adopted it, so bills waiting in the Senate or for the President were
--    shown as finished. Derived from dated stages up to today (Warsaw).
-- 2. voting_list_v: votings with the short name of the case they concern.
-- 3. citizen_search: the index has no Polish stemmer ("mieszkania" never matched
--    "mieszkań"/"mieszkaniowy") and speeches crowded out every other kind.
--
-- Idempotent. `public.` is required: exec_sql runs with pg_catalog first.

create or replace view public.process_status_v
with (security_invoker = true) as
with today as (
  select (now() at time zone 'Europe/Warsaw')::date as d
), dated as (
  select s.process_id, s.stage_type, s.stage_name, s.decision, s.stage_date::date as stage_date, s.ord
  from public.process_stages s, today
  where s.depth = 0 and s.stage_date is not null and s.stage_date::date <= today.d
), latest as (
  select distinct on (process_id) * from dated
  where stage_type is distinct from 'End'
  order by process_id, stage_date desc, ord desc
), ending as (
  select distinct on (process_id) process_id, stage_name
  from public.process_stages where stage_type = 'End'
  order by process_id, ord desc
), span as (
  select process_id, min(stage_date) as first_date from dated group by 1
), base as (
  select p.id, p.term, p.number, p.title, p.passed, p.eli_act_id, p.display_address,
         l.stage_type, l.stage_name, l.decision, l.stage_date,
         coalesce(sp.first_date, p.process_start_date, p.document_date) as start_date,
         e.stage_name as end_name,
         case p.document_type_enum when 'BILL' then 'bill' when 'DRAFT_RESOLUTION' then 'resolution' else 'other' end as kind,
         today.d as today
  from public.processes p
  cross join today
  left join latest l on l.process_id = p.id
  left join span sp on sp.process_id = p.id
  left join ending e on e.process_id = p.id
), phased as (
  select b.*,
    case
      when b.end_name ilike 'wycofan%' then 'closed'
      when b.end_name ilike 'odrzucon%' or b.end_name ilike 'nie uchwalon%' then 'closed'
      when b.eli_act_id is not null and b.passed then 'done'
      when b.kind <> 'bill' and b.passed then 'done'
      when b.stage_type = 'PresidentSignature' then 'done'
      when b.stage_type in ('ToPresident', 'PresidentToTribunal') then 'president'
      when b.stage_type in ('Veto', 'PresidentMotionConsideration')
        or (b.stage_type = 'CommitteeWork' and b.stage_name ilike '%wniosk%prezydent%') then 'president'
      -- The Sejm finished with the Senate position: next is the signature.
      when b.passed and b.stage_type = 'SenatePositionConsideration' then 'president'
      when b.passed and b.stage_type in ('SenatePosition', 'SejmReading', 'Voting', 'CommitteeWork', 'CommitteeReport') then 'senate'
      else 'sejm'
    end as phase
  from base b
)
select
  ph.id, ph.term, ph.number, ph.kind, ph.phase,
  case
    when ph.phase = 'closed' and ph.end_name ilike 'wycofan%' then 'Wycofano'
    when ph.phase = 'closed' and ph.end_name ilike 'nie uchwalon%' then 'Weto prezydenta utrzymane'
    when ph.phase = 'closed' then 'Odrzucono'
    when ph.phase = 'done' and ph.kind = 'bill' and ph.eli_act_id is not null then 'Ogłoszono ustawę'
    when ph.phase = 'done' and ph.kind = 'bill' then 'Podpisana, czeka na ogłoszenie'
    when ph.phase = 'done' and ph.kind = 'resolution' then 'Podjęto uchwałę'
    when ph.phase = 'done' then 'Rozpatrzono'
    when ph.stage_type = 'PresidentToTribunal' then 'W Trybunale Konstytucyjnym'
    when ph.stage_type in ('Veto', 'PresidentMotionConsideration')
      or (ph.phase = 'president' and ph.stage_type = 'CommitteeWork') then 'Weto prezydenta'
    when ph.phase = 'president' and ph.stage_type = 'ToPresident' then 'Przekazana prezydentowi'
    when ph.phase = 'president' then 'Po Senacie, przed decyzją prezydenta'
    when ph.phase = 'senate' and ph.stage_type = 'SejmReading' then 'Uchwalona przez Sejm, czeka na Senat'
    when ph.phase = 'senate' then 'Po stanowisku Senatu'
    when ph.stage_type in ('CommitteeWork', 'CommitteeReport', 'Reading') then 'W komisji'
    when ph.stage_type in ('SejmReading', 'Voting') then 'W trakcie czytań w Sejmie'
    when ph.stage_type = 'ReadingReferral' then 'Czeka na pierwsze czytanie'
    else 'Wpłynęło do Sejmu'
  end as status_label,
  coalesce(nullif(btrim(pr.short_title), ''), ph.title) as headline,
  ph.title,
  pr.impact_punch as lead,
  pr.topic_tags, pr.sponsor_authority,
  ph.start_date, ph.stage_date as last_date, ph.stage_type as last_stage_type,
  greatest(0, ph.today - ph.stage_date) as idle_days,
  -- Open case with no recorded step for half a year.
  (ph.phase = 'sejm' and ph.stage_date is not null and ph.today - ph.stage_date >= 180) as stalled,
  ph.display_address
from phased ph
left join public.prints pr on pr.term = ph.term and pr.number = ph.number;

comment on view public.process_status_v is
  'Current phase of every process (sejm|senate|president|done|closed) from dated stages; source of truth for the public case directory.';
grant select on public.process_status_v to anon, authenticated, service_role;

create or replace view public.voting_list_v
with (security_invoker = true) as
select v.id, v.term, v.sitting, v.voting_number, v.date, v.title, v.topic, v.description, v.short_title,
       v.yes, v.no, v.abstain, v.majority_votes, v.motion_polarity, v.kind::text as kind,
       subject.number as print_number, subject.short_title as print_title
from public.votings v
left join lateral (
  select p.number, p.short_title
  from public.voting_print_links l
  join public.prints p on p.id = l.print_id
  where l.voting_id = v.id and not coalesce(p.is_meta_document, false)
  order by (p.document_category in ('projekt_ustawy', 'projekt_uchwaly')) desc nulls last,
           (l.role = 'main') desc, p.short_title is null, p.id
  limit 1
) subject on true;
comment on view public.voting_list_v is 'Votings with the case they concern, for lists.';
grant select on public.voting_list_v to anon, authenticated, service_role;

create index if not exists voting_print_links_voting_id_idx on public.voting_print_links (voting_id);
create index if not exists process_stages_process_date_idx on public.process_stages (process_id, stage_date desc, ord desc);

-- ── Search ────────────────────────────────────────────────────────────────

-- Cuts one inflectional ending from an already lowercased, unaccented word.
-- Used only on the query side together with prefix matching, so it widens
-- recall ("mieszkania" → mieszkan* → mieszkań, mieszkaniowy) and never needs
-- a reindex. Short words stay intact.
create or replace function public.polish_light_stem(p_word text)
returns text language sql immutable parallel safe set search_path = 'public' as $fn$
  select case
    when p_word ~ '[0-9]' or length(p_word) < 5 then p_word
    else coalesce(
      (select left(p_word, length(p_word) - length(e))
         from unnest(array['iami','iach','iego','iemu','ami','ach','owi','ego','emu','ych','ymi','ich','imi',
                           'iom','iem','iow','om','ow','em','ej','ia','ie','iu','io','ii','a','e','i','o','u','y']) as e
        where right(p_word, length(e)) = e and length(p_word) - length(e) >= 4
        order by length(e) desc limit 1), p_word)
  end
$fn$;

create or replace function public.citizen_search_query(p_input text)
returns tsquery language plpgsql stable set search_path = 'public' as $fn$
declare
  v_terms text[];
begin
  if p_input is null or length(trim(p_input)) = 0 then return null; end if;
  -- "podatek" / "podatku", "składka" / "składek": the e disappears in other cases.
  select array_agg(case when t ~ '^[a-z]{3,}ek$'
                        then '(' || t || ':* | ' || left(t, -2) || 'k:*)'
                        else public.polish_light_stem(t) || ':*' end order by n) into v_terms
  from unnest(regexp_split_to_array(regexp_replace(lower(unaccent(p_input)), '[^a-z0-9]+', ' ', 'g'), ' '))
       with ordinality as w(t, n)
  where length(t) >= 2
    and t <> all (array['na','do','od','po','za','ze','we','dla','oraz','lub','nad','pod','przy','przez','nie','sie','czy','jak','co','ktory','nr']);
  if v_terms is null then return null; end if;
  return to_tsquery('simple', array_to_string(v_terms, ' & '));
end;
$fn$;

-- Summaries carry the words citizens actually type; index them too.
do $do$
begin
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'prints' and column_name = 'search_tsv'
                   and generation_expression like '%summary_plain%') then
    alter table public.prints drop column if exists search_tsv;
    alter table public.prints add column search_tsv tsvector generated always as (
      setweight(to_tsvector('public.polish_unaccent'::regconfig, coalesce(short_title, '') || ' ' || coalesce(title, '')), 'A')
      || setweight(to_tsvector('public.polish_unaccent'::regconfig, coalesce(impact_punch, '')), 'B')
      || setweight(to_tsvector('public.polish_unaccent'::regconfig, coalesce(summary_plain, '')), 'C')) stored;
  end if;
end $do$;
create index if not exists prints_search_tsv_idx on public.prints using gin (search_tsv);

-- Every kind keeps its own share of an "all" search, so 50k speeches cannot
-- hide bills. Recent items win ties. Headlines are built only for returned rows.
-- New name: polish_fts_query on prod belongs to supabase_admin and cannot be
-- replaced; the mobile app keeps the old polish_fts_search.
create or replace function public.citizen_search(p_query text, p_scope text default 'all', p_limit integer default 20)
returns table(kind text, entity_id text, rank real, headline text)
language plpgsql stable set search_path = 'public' as $fn$
declare
  q tsquery := public.citizen_search_query(p_query);
  q_norm text := trim(regexp_replace(lower(unaccent(coalesce(p_query, ''))), '[^a-z0-9]+', ' ', 'g'));
  lim int := least(greatest(coalesce(p_limit, 20), 1), 200);
  share int;
  hl constant text := 'StartSel=<mark>,StopSel=</mark>,MaxFragments=1,MaxWords=22,MinWords=8,ShortWord=2,HighlightAll=false';
begin
  if q is null and length(q_norm) < 2 then return; end if;
  share := case when p_scope = 'all' then greatest(lim / 5, 3) else lim end;
  return query
  with
    print_hits as (
      select p.id, p.term, p.number,
        (ts_rank(p.search_tsv, q) * (1 + 0.5 * exp(-greatest(0, current_date - p.change_date::date) / 365.0)))::real r
      from prints p
      where q is not null and p_scope in ('all','print') and not p.is_meta_document and p.search_tsv @@ q
      order by r desc limit share
    ),
    voting_hits as (
      select v.id, (ts_rank(v.search_tsv, q) * (1 + 0.5 * exp(-greatest(0, current_date - v.date::date) / 365.0)))::real r
      from votings v
      where q is not null and p_scope in ('all','voting') and v.search_tsv @@ q
      order by r desc, v.date desc limit share
    ),
    promise_hits as (
      select pr.id, ts_rank(pr.search_tsv, q)::real r from promises pr
      where q is not null and p_scope in ('all','promise') and pr.search_tsv @@ q
      order by r desc limit share
    ),
    committee_hits as (
      select c.id, ts_rank(c.search_tsv, q)::real r from committees c
      where q is not null and p_scope in ('all','committee') and c.search_tsv @@ q
      order by r desc limit share
    ),
    statement_hits as (
      select s.id, ts_rank(s.search_tsv, q, 1)::real r from proceeding_statements s
      where q is not null and p_scope in ('all','statement') and s.search_tsv @@ q
      order by r desc, s.id desc limit share
    ),
    mp_hits as (
      select m.id, m.first_last_name, greatest(similarity(m.normalized_full_name, q_norm),
                                               word_similarity(q_norm, m.normalized_full_name))::real r
      from mps m
      where length(q_norm) >= 3 and p_scope in ('all','mp')
        and (m.normalized_full_name % q_norm or q_norm <% m.normalized_full_name)
        and greatest(similarity(m.normalized_full_name, q_norm), word_similarity(q_norm, m.normalized_full_name)) >= 0.6
      order by r desc limit share
    )
  select x.kind, x.entity_id, x.rank, x.headline from (
    select 1 o, 'mp'::text kind, m.id::text entity_id, m.r rank, m.first_last_name headline from mp_hits m
    union all
    select 2, 'print', h.term || ':' || h.number, h.r,
      ts_headline('polish_unaccent', coalesce(p.impact_punch, p.title, ''), q, hl)
      from print_hits h join prints p on p.id = h.id
    union all
    select 3, 'voting', h.id::text, h.r, ts_headline('polish_unaccent', coalesce(v.title, v.topic, ''), q, hl)
      from voting_hits h join votings v on v.id = h.id
    union all
    select 4, 'committee', h.id::text, h.r, ts_headline('polish_unaccent', coalesce(c.name, ''), q, hl)
      from committee_hits h join committees c on c.id = h.id
    union all
    select 5, 'promise', h.id::text, h.r, ts_headline('polish_unaccent', coalesce(pr.title, ''), q, hl)
      from promise_hits h join promises pr on pr.id = h.id
    union all
    select 6, 'statement', h.id::text, h.r, ts_headline('polish_unaccent', coalesce(s.body_text, ''), q, hl)
      from statement_hits h join proceeding_statements s on s.id = h.id
  ) x
  order by x.o, x.rank desc
  limit lim;
end;
$fn$;
grant execute on function public.citizen_search(text, text, integer) to anon, authenticated, service_role;

-- ── Transcript gaps ─────────────────────────────────────────────────────────
-- The 90-day lookback meant that days missed once (13-15 May 2026) were never
-- retried. A filled day leaves the list, so scanning the whole term is cheap.
create or replace function public.proceeding_day_gaps(p_term integer)
returns table(number integer, date date, statements bigint, missing_bodies bigint)
language sql stable as $fn$
  select p.number, d.date, count(s.id), count(s.id) filter (where s.body_text is null)
  from public.proceedings p
  join public.proceeding_days d on d.proceeding_id = p.id
  left join public.proceeding_statements s on s.proceeding_day_id = d.id
  where p.term = p_term and d.date <= current_date
  group by p.number, d.date
  having count(s.id) = 0 or count(s.id) filter (where s.body_text is null) > 0
$fn$;

notify pgrst, 'reload schema';
