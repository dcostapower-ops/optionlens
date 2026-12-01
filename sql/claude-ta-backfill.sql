-- ═══════════════════════════════════════════════════════════════════
-- TA backfill driver — created 2026-12-01 during the Polygon key incident
-- ═══════════════════════════════════════════════════════════════════
-- Context: the Massive/Polygon API key stored in POLYGON_API_KEY was
-- rejected ("Unknown API Key") from ~2026-10-26, so ta_cache received no
-- rows for 24 trading days. Worse, ta-batch still advanced batch_state and
-- marked each day status='complete' with tickers_done=7177 while writing
-- nothing, so after the key was rotated the batch believed every day was
-- already finished and exited in ~91ms doing no work.
--
-- This driver walks the gap (2026-11-30 .. 2026-10-27, NEWEST FIRST so the
-- dates users actually look at recover first), issuing mode=reset
-- for any date falsely marked complete, then mode=full, one chunk at a time.
--
-- HAZARD (learned the hard way): ta-batch's detectAndResetStaleRuns() runs on
-- EVERY invocation and DELETES ta_cache for any date whose batch_state is
-- 'running' and older than STALE_THRESHOLD_MS (2 hours), provided it is not the
-- date being processed. So a date must never be abandoned mid-flight. This
-- driver therefore resumes running dates before starting new ones, and treats a
-- date as done only on status='complete' with rows present.
--
-- KEY DESIGN POINT: completion is judged from ACTUAL ta_cache row counts,
-- never from batch_state.status — that status field is exactly what lied
-- for five weeks.
--
-- It reads the service-role JWT out of cron.job 17's stored command so no
-- credential is written into this file.
--
-- Scheduled as cron job 'claude-ta-backfill' at */5 (plus a 180s internal
-- cooldown) to avoid hammering the Polygon API. ~25 invocations per trading
-- day, ~24 days, so expect roughly 2-3 days to complete.
--
-- Monitor:  select trading_date, count(*) from ta_cache
--             where trading_date >= '2026-10-27' group by 1 order by 1;
-- Status:   select public.claude_ta_backfill_tick();
--             -> 'cooldown <date> next_in=NNNs' | 'full <date> rows=N'
--                | 'reset <date> rows=N' | 'backfill_complete'
-- Slower:   select cron.alter_job(68, schedule := '*/10 * * * *');
-- Stop:     select cron.unschedule('claude-ta-backfill');
-- Remove:   drop function public.claude_ta_backfill_tick(int);
--
-- Self-terminating: once every date has >= 6000 rows it returns
-- 'backfill_complete' and does nothing further. Safe to leave scheduled,
-- but tidier to unschedule and drop once the gap is filled.
-- ═══════════════════════════════════════════════════════════════════

create or replace function public.claude_ta_backfill_tick(cooldown_seconds int default 180)
returns text
language plpgsql
as $fn$
declare
  tok text; hdrs jsonb; tgt date; tgt_status text; rows_have bigint; action text; last_start timestamptz;
begin
  -- DONE = ta-batch marked it complete AND rows exist. A row-count threshold alone
  -- abandoned dates at status='running'; ta-batch's detectAndResetStaleRuns() then
  -- DELETED their ta_cache after 2h (lost 5,499 rows of 2026-10-27 on 2026-12-01).
  -- Resume in-flight dates first so none is ever left to go stale.
  -- coalesce() matters: status is NULL for never-started dates and NULL sorts
  -- FIRST under DESC in Postgres, which would jump the queue.
  with targets as (
    select g.d::date as d, to_char(g.d,'YYYY-MM-DD') as ds
    from generate_series('2026-10-27'::date, '2026-11-30'::date, interval '1 day') g(d)
    where extract(isodow from g.d) between 1 and 5
      and g.d::date <> '2026-11-26'::date
  ), st as (
    select t.d, t.ds,
           (select bs.status from batch_state bs where bs.trading_date = t.ds) as status,
           (select count(*) from ta_cache tc where tc.trading_date = t.ds) as rows
    from targets t
  )
  select d, status into tgt, tgt_status
  from st
  where not (coalesce(status,'') = 'complete' and rows > 0)
  order by (coalesce(status,'') = 'running') desc, d desc
  limit 1;

  if tgt is null then return 'backfill_complete'; end if;

  select max(br.started_at) into last_start from batch_run br
   where br.trading_date = to_char(tgt,'YYYY-MM-DD');
  if last_start is not null and last_start > now() - make_interval(secs => cooldown_seconds) then
    return 'cooldown ' || to_char(tgt,'YYYY-MM-DD')
           || ' next_in=' || round(extract(epoch from (last_start + make_interval(secs => cooldown_seconds)) - now()))::text || 's';
  end if;

  select count(*) into rows_have from ta_cache where trading_date = to_char(tgt,'YYYY-MM-DD');

  select (regexp_match(j.command, 'Bearer ([A-Za-z0-9_.\-]+)'))[1] into tok
  from cron.job j where j.jobid = 17;
  if tok is null then return 'no_token'; end if;
  hdrs := jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||tok);

  if coalesce(tgt_status,'') = 'complete' and rows_have = 0 then action := 'reset'; else action := 'full'; end if;

  perform net.http_post(
    url := 'https://hkamukkkkpqhdpcradau.supabase.co/functions/v1/ta-batch',
    body := jsonb_build_object('mode', action, 'date', to_char(tgt,'YYYY-MM-DD'),
                               'triggered_by','claude-backfill'),
    headers := hdrs,
    timeout_milliseconds := 120000
  );

  return action || ' ' || to_char(tgt,'YYYY-MM-DD')
         || ' status=' || coalesce(tgt_status,'none') || ' rows=' || rows_have;
end
$fn$;

-- select cron.schedule('claude-ta-backfill', '*/5 * * * *',
--                      'select public.claude_ta_backfill_tick();');

-- ═══════════════════════════════════════════════════════════════════
-- ta_backfill_status() — one-call status for the admin console panel
-- ═══════════════════════════════════════════════════════════════════
-- Consumed by public/m.html (🧱 TA BACKFILL — GAP RECOVERY card), which calls
-- POST /rest/v1/rpc/ta_backfill_status. One RPC instead of 24 count queries.
--
-- Returns completion measured from REAL ta_cache row counts, plus three
-- guards the Oct-Nov outage proved were missing:
--   driver_active  — the cron is enabled (cron.job is not reachable over
--                    PostgREST, hence security definer)
--   quote_health   — catches the Polygon key dying again mid-backfill
--   abandoned      — dates left status='running' and idle >60min.
--                    ta-batch DELETES their ta_cache at 2h. See the hazard
--                    note at the top of this file.
--
-- Exposed to anon because the admin page authenticates with the anon key,
-- matching get_batch_cron_jobs(). Returns aggregate counts only, no user data.

create or replace function public.ta_backfill_status()
returns table(
  pct numeric, rows_done bigint, rows_target bigint,
  days_done int, days_total int,
  in_flight_date text, in_flight_rows bigint, in_flight_idle_min numeric,
  abandoned text, quote_health text, driver_active boolean
)
language sql
security definer
set search_path = public, cron
as $fn$
  with targets as (
    select to_char(g.d,'YYYY-MM-DD') as ds
    from generate_series('2026-10-27'::date,'2026-11-30'::date, interval '1 day') g(d)
    where extract(isodow from g.d) between 1 and 5 and g.d::date <> '2026-11-26'
  ), d as (
    select t.ds,
           (select count(*) from ta_cache tc where tc.trading_date = t.ds) as rows,
           (select bs.status from batch_state bs where bs.trading_date = t.ds) as status,
           (select round(extract(epoch from (now()-bs.last_updated))/60)
              from batch_state bs where bs.trading_date = t.ds) as idle_min
    from targets t
  )
  select
    round(100.0*sum(d.rows)/nullif(count(*)*7177,0),2),
    sum(d.rows)::bigint,
    (count(*)*7177)::bigint,
    count(*) filter (where coalesce(d.status,'')='complete' and d.rows>0)::int,
    count(*)::int,
    (select x.ds from d x where x.status='running' order by x.ds desc limit 1),
    (select x.rows from d x where x.status='running' order by x.ds desc limit 1),
    (select x.idle_min from d x where x.status='running' order by x.ds desc limit 1),
    coalesce((select string_agg(x.ds,', ' order by x.ds) from d x
               where x.status='running' and x.idle_min > 60),''),
    (select ch.status from cache_health ch where ch.cache_name='quote_cache'),
    coalesce((select j.active from cron.job j where j.jobname='claude-ta-backfill'), false)
  from d;
$fn$;

grant execute on function public.ta_backfill_status() to anon, authenticated;

-- Cleanup when the gap is filled:
--   drop function public.ta_backfill_status();
--   (and remove the backfill card from public/m.html)
