-- HOS CENTRAL member directory access
-- Active members can discover every active profile across branches and see their affiliations.
-- Personal email remains unavailable to authenticated API clients.
drop policy if exists "profiles visible by scope" on public.profiles;
create policy "active members view global directory"
on public.profiles for select to authenticated
using (
  id = (select auth.uid())
  or private.is_admin()
  or (private.is_active_member() and status = 'Active')
  or account_manager_id = (select auth.uid())
);
drop policy if exists "members view profile affiliations" on public.profile_affiliations;
create policy "active members view global profile affiliations"
on public.profile_affiliations for select to authenticated
using (
  private.is_admin()
  or profile_id = (select auth.uid())
  or (
    private.is_active_member()
    and exists (
      select 1 from public.profiles p
      where p.id = profile_affiliations.profile_id and p.status = 'Active'
    )
  )
);
revoke select on public.profiles from authenticated;
grant select (id,agent_number,display_name,branch_id,role,status,account_manager_id,created_at,updated_at,avatar_path,bio,headline,section) on public.profiles to authenticated;
