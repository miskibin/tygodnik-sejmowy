-- law_search joined every article in the catalogue (330k rows, 1.2 GB) before
-- looking at the text index, so each public query hit the 3 s statement limit.
-- Start from the text index instead. Also match inflected forms, and put acts
-- in force ahead of repealed and amending ones.
create or replace function public.law_search(p_query text, p_date date default current_date, p_root text default null, p_article text default null,
  p_limit integer default 40, p_index text default null, p_vector text default null, p_version text default null)
returns table(unit_id text, version_id text, score double precision, retrieval text)
language plpgsql stable set search_path to 'public', 'pg_temp'
as $function$
declare
  d integer;
  exact tsquery;
  loose tsquery;
begin
  if length(p_query)>1000 or p_limit<1 or p_limit>50 then raise exception 'Invalid search bounds'; end if;
  if p_vector is not null then
    select dimension into d from public.law_embedding_indexes where id=p_index;
    if d is null or vector_dims(p_vector::vector)<>d then raise exception 'Query model/index/dimension mismatch'; end if;
  end if;
  exact := websearch_to_tsquery('public.polish_unaccent', p_query);
  loose := coalesce(public.citizen_search_query(p_query), exact);
  return query with newest as materialized (
    select distinct on (v.root_eli_id) v.id, v.root_eli_id
    from public.law_versions v join public.law_version_checks c on c.version_id=v.id
    where (p_root is null or v.root_eli_id=p_root) and c.status<>'rejected'
      and (p_version is null or v.id=p_version)
      and (p_version is not null or v.document_date is null or v.document_date<=p_date)
    order by v.root_eli_id, v.document_date desc nulls last, v.captured_at desc, v.id
  ), by_article as (
    select u.id, u.version_id, 1::double precision as r
    from newest n join public.law_units u on u.version_id=n.id
    where p_article is not null and u.article_number=p_article
  ), matched as (
    -- Ranking reads each article's index entry, which is slow for thousands of
    -- rows. For very common words keep the likeliest ones: exact wording first,
    -- then acts in force, then the opening articles of each act.
    select t.* from (select u.id, u.version_id, u.ordinal, e.id is not null as is_exact,
      case when a.in_force='IN_FORCE' then 1 else 0.2 end
        * case when a.title ~* 'o zmianie|zmieniając|przepisy wprowadzające' then 0.4 else 1 end as quality
    from public.law_units u join newest n on n.id=u.version_id join public.acts a on a.eli_id=n.root_eli_id
      left join (select x.id from public.law_units x where x.fts @@ exact) e on e.id=u.id
    where p_article is null and u.fts @@ (loose || exact)) t
    order by t.quality * case when t.is_exact then 2 else 1 end desc, t.ordinal, t.id limit 1200
  ), by_text as (
    select m.id, m.version_id,
      (ts_rank_cd(u.fts, loose, 1) + case when m.is_exact then 0.3 else 0 end) * m.quality as r
    from matched m join public.law_units u on u.id=m.id
  ), lexical as (
    select x.id, x.version_id, row_number() over(order by x.r desc, x.id) as rank
    from (select * from by_article union all select * from by_text) x
    order by x.r desc, x.id limit 50
  ), semantic as (
    select e.unit_id as id, u.version_id, row_number() over(order by e.vec <=> p_vector::vector, e.unit_id) as rank
    from public.law_unit_embeddings e join public.law_units u on u.id=e.unit_id join newest n on n.id=u.version_id
    where p_vector is not null and e.index_id=p_index and e.body_sha256=u.body_sha256
      and (p_article is null or u.article_number=p_article)
    order by e.vec <=> p_vector::vector limit 50
  ) select coalesce(l.id,s.id)::text, coalesce(l.version_id,s.version_id)::text,
    (coalesce(1.0/(60+l.rank),0)+coalesce(1.0/(60+s.rank),0))::double precision,
    case when l.id is not null and s.id is not null then 'hybrid' when s.id is not null then 'semantic' else 'lexical' end
  from lexical l full outer join semantic s on l.id=s.id
  order by 3 desc, 1 limit p_limit;
end $function$;
