-- 0009 — audit total count for the pagination control (UI defects task 2).
-- SECURITY DEFINER: the app role never reads audit_log directly. The count carries the
-- same active-admin check as app.admin_audit_page and is granted to dpa_app only.
CREATE OR REPLACE FUNCTION app.admin_audit_total(p_actor_id uuid)
RETURNS bigint
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT count(*)
    FROM public.audit_log AS a
   WHERE EXISTS (
           SELECT 1 FROM public.users AS x
            WHERE x.id = p_actor_id AND x.role = 'admin' AND x.status = 'active'
         )
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION app.admin_audit_total(uuid) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app.admin_audit_total(uuid) TO dpa_app;
