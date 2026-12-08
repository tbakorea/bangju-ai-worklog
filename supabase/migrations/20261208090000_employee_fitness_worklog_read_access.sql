begin;
-- Approved Bangju/Beyond employees may read Fitness worklogs only through
-- the scoped coworker RPC. Existing write and administrative policies remain.
create or replace function public.can_view_beyond_company_fitness_worklogs()
returns boolean language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and coalesce(p.approval_status, 'pending') = 'approved'
      and concat_ws(' ', p.org, p.workplace) ~* '방주|bangju|비욘드|beyond'
  );
$$;
revoke all on function public.can_view_beyond_company_fitness_worklogs() from public, anon;
grant execute on function public.can_view_beyond_company_fitness_worklogs() to authenticated;

commit;
