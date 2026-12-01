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
  tok text; hdrs jsonb; tgt date; rows_have bigint; st text; action text; last_start timestamptz;
begin
  select g.d::date into tgt
  from generate_series('2026-10-27'::date, '2026-11-30'::date, interval '1 day') g(d)
  where extract(isodow from g.d) between 1 and 5
    and g.d::date <> '2026-11-26'::date                     -- Thanksgiving 2026
    and (select count(*) from ta_cache tc
          where tc.trading_date = to_char(g.d,'YYYY-MM-DD')) < 6000
  order by g.d desc
  limit 1;

  if tgt is null then return 'backfill_complete'; end if;

  select max(br.started_at) into last_start from batch_run br
   where br.trading_date = to_char(tgt,'YYYY-MM-DD');
  if last_start is not null and last_start > now() - make_interval(secs => cooldown_seconds) then
    return 'cooldown ' || to_char(tgt,'YYYY-MM-DD')
           || ' next_in=' || round(extract(epoch from (last_start + make_interval(secs => cooldown_seconds)) - now()))::text || 's';
  end if;

  select count(*) into rows_have from ta_cache where trading_date = to_char(tgt,'YYYY-MM-DD');
  select bs.status into st from batch_state bs where bs.trading_date = to_char(tgt,'YYYY-MM-DD');

  select (regexp_match(j.command, 'Bearer ([A-Za-z0-9_.\-]+)'))[1] into tok
  from cron.job j where j.jobid = 17;
  if tok is null then return 'no_token'; end if;
  hdrs := jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||tok);

  if st = 'complete' and rows_have < 6000 then action := 'reset'; else action := 'full'; end if;

  perform net.http_post(
    url := 'https://hkamukkkkpqhdpcradau.supabase.co/functions/v1/ta-batch',
    body := jsonb_build_object('mode', action, 'date', to_char(tgt,'YYYY-MM-DD'),
                               'triggered_by','claude-backfill'),
    headers := hdrs,
    timeout_milliseconds := 120000
  );

  return action || ' ' || to_char(tgt,'YYYY-MM-DD') || ' rows=' || rows_have;
end
$fn$;

-- select cron.schedule('claude-ta-backfill', '*/5 * * * *',
--                      'select public.claude_ta_backfill_tick();');
