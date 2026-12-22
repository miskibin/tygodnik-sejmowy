-- Personnel votes ("ON_LIST") carry a tally per candidate that load_votings
-- drops. Expose it from the staged Sejm payload so results can name who won.
create or replace view public.voting_list_v as
select v.id, v.term, v.sitting, v.voting_number, v.date, v.title, v.topic, v.description, v.short_title,
  v.yes, v.no, v.abstain, v.majority_votes, v.motion_polarity, v.kind::text as kind,
  subject.number as print_number, subject.short_title as print_title,
  case when v.kind::text = 'ON_LIST' then (
    select jsonb_agg(jsonb_build_object('name', initcap(lower(o->>'option')), 'votes', (o->>'votes')::int) order by (o->>'votes')::int desc)
    from public._stage_votings s, jsonb_array_elements(s.payload->'votingOptions') o
    where s.term = v.term and s.natural_id = v.sitting || '__' || v.voting_number and jsonb_typeof(s.payload->'votingOptions') = 'array'
  ) end as options
from public.votings v
left join lateral (
  select p.number, p.short_title
  from public.voting_print_links l join public.prints p on p.id = l.print_id
  where l.voting_id = v.id and not coalesce(p.is_meta_document, false)
  order by (p.document_category = any (array['projekt_ustawy', 'projekt_uchwaly'])) desc nulls last, (l.role = 'main') desc, (p.short_title is null), p.id
  limit 1
) subject on true;
