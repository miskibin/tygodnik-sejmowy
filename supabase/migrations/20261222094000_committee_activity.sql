-- Committee activity used to be counted in the client from the first 1000 of
-- some 5000 sittings (PostgREST row cap), so most committees looked dormant.
create or replace view public.committee_activity with (security_invoker = true) as
select c.id as committee_id, c.term,
  count(s.id) filter (where s.status is distinct from 'PLANNED' and s.date <= current_date) as held,
  count(s.id) filter (where s.status is distinct from 'PLANNED' and s.date <= current_date and s.date > current_date - 30) as held_30d,
  max(s.date) filter (where s.status is distinct from 'PLANNED' and s.date <= current_date) as last_date,
  min(s.date) filter (where s.date > current_date) as next_date
from public.committees c left join public.committee_sittings s on s.committee_id = c.id
group by c.id, c.term;
grant select on public.committee_activity to anon, authenticated, service_role;
