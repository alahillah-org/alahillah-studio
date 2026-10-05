-- Text rules (P1-04): the helpers behind every free-text check constraint, and the limits on each
-- catalog column. packages/data/src/schemas.ts mirrors them in Zod; the cases below are the
-- shared fixtures (packages/data/src/text.test.ts uses the same strings).
begin;
\ir _helpers.psql

select plan(44);

-- private.is_plain_text(value, max_length, multiline) -------------------------------------------
select ok(private.is_plain_text('Haircut', 200, false), 'plain text');
select ok(private.is_plain_text('قص الشعر', 200, false), 'Arabic text');
select ok(not private.is_plain_text(null, 200, false), 'null is not plain text');
select ok(not private.is_plain_text('', 200, false), 'empty is not plain text');
select ok(not private.is_plain_text(E' \t\u00a0\u2003\u3000 ', 200, false), 'Unicode white space only is blank');
select ok(private.is_plain_text(repeat('x', 200), 200, false), 'exactly the maximum length');
select ok(not private.is_plain_text(repeat('x', 201), 200, false), 'over the maximum length');
select ok(private.is_plain_text(repeat('😀', 200), 200, false), 'length counts characters, not bytes or UTF-16 units');
select ok(not private.is_plain_text(E'a\nb', 200, false), 'a line break in single-line text');
select ok(private.is_plain_text(E'a\nb\tc', 200, true), 'line breaks and tabs in multi-line text');
select ok(not private.is_plain_text(E'a\u2028b', 200, false), 'a line separator in single-line text');
select ok(not private.is_plain_text(E'a\u2029b', 200, false), 'a paragraph separator in single-line text');
select ok(private.is_plain_text(E'a\u2028b\u2029c', 200, true), 'line and paragraph separators in multi-line text');
select ok(not private.is_plain_text(E'a\rb', 200, true), 'a carriage return (normalise to \n first)');
select ok(not private.is_plain_text(E'a\u0007b', 200, true), 'a C0 control character');
select ok(not private.is_plain_text(E'a\u0085b', 200, true), 'a C1 control character');
select ok(not private.is_plain_text(E'a\u007fb', 200, true), 'DEL');
select ok(not private.is_plain_text(E'a\u202eb', 200, true), 'a right-to-left override');
select ok(not private.is_plain_text(E'a\u2067b', 200, true), 'a right-to-left isolate');
select ok(private.is_plain_text(E'a\u200fb', 200, true), 'a direction mark is allowed in catalog text');

-- private.has_format_chars: refused in visitor single-line fields ------------------------------
select ok(private.has_format_chars(E'a\u200bb'), 'zero-width space');
select ok(private.has_format_chars(E'a\u200db'), 'zero-width joiner');
select ok(private.has_format_chars(E'\u200fAhmed'), 'right-to-left mark');
select ok(private.has_format_chars(E'a\ufeffb'), 'byte order mark');
select ok(private.has_format_chars(E'a\u061cb'), 'Arabic letter mark');
select ok(not private.has_format_chars('Layla Hassan ليلى'), 'ordinary names have none');

-- private.trim_text ---------------------------------------------------------------------------
select is(private.trim_text(E'\u00a0 Layla \u3000\n'), 'Layla', 'trims Unicode white space at both ends');
select is(private.trim_text(E'a \u00a0 b'), E'a \u00a0 b', 'keeps inner spaces');

-- private.is_localized_text(value, max_length, multiline) ----------------------------------------
select ok(private.is_localized_text('{"en": "Haircut", "ar": "قص الشعر"}', 200, false), 'both languages');
select ok(private.is_localized_text('{"ar": "قص الشعر"}', 200, false), 'Arabic only (hidden on the English site)');
select ok(not private.is_localized_text('{}', 200, false), 'no language');
select ok(not private.is_localized_text('{"en": "Haircut", "ar": ""}', 200, false), 'an empty Arabic value (it would render empty instead of hiding)');
select ok(not private.is_localized_text('{"en": "Haircut", "fr": "Coupe"}', 200, false), 'another language key');
select ok(not private.is_localized_text('{"en": 1}', 200, false), 'a non-string value');
select ok(not private.is_localized_text('["Haircut"]', 200, false), 'not an object');

-- private.is_hostname_list --------------------------------------------------------------------
select ok(private.is_hostname_list('["example.ae", "www.example.ae"]'), 'hostnames');
select ok(private.is_hostname_list('[]'), 'no hostnames');
select ok(not private.is_hostname_list('["localhost"]'), 'a single label');
select ok(not private.is_hostname_list('["-bad.example.ae"]'), 'a label starting with a hyphen');

-- Column limits ----------------------------------------------------------------------------------
select throws_ok(
  $$ update public.services set short_desc = jsonb_build_object('en', repeat('x', 301)) where id = tests.id('service_a1') $$,
  '23514', null, 'a short description is at most 300 characters'
);
select lives_ok(
  $$ update public.services set body = jsonb_build_object('en', E'First paragraph.\n\nSecond paragraph.', 'ar', E'فقرة أولى.\n\nفقرة ثانية.') where id = tests.id('service_a1') $$,
  'a body may have paragraphs'
);
select throws_ok(
  $$ update public.services set body = jsonb_build_object('en', repeat('x', 5001)) where id = tests.id('service_a1') $$,
  '23514', null, 'a body is at most 5000 characters'
);
select throws_ok(
  $$ update public.services set price_label = '{"en": "AED\n50"}' where id = tests.id('service_a1') $$,
  '23514', null, 'a price label is one line'
);
select throws_ok(
  $$ update public.services set name = jsonb_build_object('ar', repeat('س', 201)) where id = tests.id('service_a1') $$,
  '23514', null, 'a service name is at most 200 characters'
);

select * from finish();
rollback;
