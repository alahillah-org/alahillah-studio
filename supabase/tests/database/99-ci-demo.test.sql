-- TEMPORARY (P1-01 acceptance criterion 1): a failing pgTAP test, reverted in the next commit.
begin;
\ir _helpers.psql

select plan(1);
select ok(false, 'temporary failing database test (P1-01 CI demo)');
select * from finish();
rollback;
