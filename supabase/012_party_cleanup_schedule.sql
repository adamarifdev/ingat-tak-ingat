-- Hosted Supabase only; PGlite tests run the cleanup function directly.
create extension if not exists pg_cron;
select cron.schedule('iti-party-cleanup','*/5 * * * *',$job$select iti.cleanup_parties(); delete from cron.job_run_details where jobid=(select jobid from cron.job where jobname='iti-party-cleanup') and end_time<now()-interval '7 days';$job$);
