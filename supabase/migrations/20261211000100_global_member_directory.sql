-- HOS CENTRAL member directory access
-- Active members can discover every active profile across branches.
-- Email remains private at the column-permission layer.
drop policy if exists "profiles visible by scope" on public.profiles;
create policy "active members view global directory"
on public.profiles for select to authenticated
using (
  id = (select auth.uid())
  or private.is_admin()
  or (private.is_active_member() and status = 'Active')
  or account_manager_id = (select auth.uid())
);
revoke select (email) on public.profiles from authenticated;
