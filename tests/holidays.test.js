// The Philippine holiday calendar: dates and kinds as proclaimed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { holidaysIn, isAnnounced } from '../src/lib/holidays.js';

// "?" marks a date or holiday that is expected but not announced.
const list = (year) => holidaysIn(year).map((h) => `${h.date.slice(5)} ${h.kind}${h.tentative ? '?' : ''} ${h.name}`);

test('2027 is as Proclamation 1427 declares it, plus the working holidays set by law', () => {
  assert.deepEqual(list(2027), [
    '01-01 regular New Year’s Day',
    '01-23 working First Philippine Republic Day',
    '02-06 special Chinese New Year',
    '02-25 working EDSA People Power Anniversary',
    '03-10 regular? Eid’l Fitr',
    '03-25 regular Maundy Thursday',
    '03-26 regular Good Friday',
    '03-27 special Black Saturday',
    '04-09 regular Araw ng Kagitingan',
    '05-01 regular Labor Day',
    '05-17 regular? Eid’l Adha',
    '06-12 regular Independence Day',
    '07-27 working Iglesia ni Cristo Anniversary',
    '08-19 working Manuel L. Quezon Day',
    '08-21 special Ninoy Aquino Day',
    '08-30 regular National Heroes Day',
    '09-08 working Feast of the Nativity of Mary',
    '11-01 special All Saints’ Day',
    '11-02 special All Souls’ Day',
    '11-30 regular Bonifacio Day',
    '12-08 special Feast of the Immaculate Conception',
    '12-24 special Christmas Eve',
    '12-25 regular Christmas Day',
    '12-30 regular Rizal Day',
    '12-31 special Last Day of the Year',
  ]);
});

test('2026 is as Proclamation 1006 and the two Eid proclamations declare it', () => {
  assert.deepEqual(list(2026), [
    '01-01 regular New Year’s Day',
    '01-23 working First Philippine Republic Day',
    '02-17 special Chinese New Year',
    '02-25 working EDSA People Power Anniversary',
    '03-20 regular Eid’l Fitr',
    '04-02 regular Maundy Thursday',
    '04-03 regular Good Friday',
    '04-04 special Black Saturday',
    '04-09 regular Araw ng Kagitingan',
    '05-01 regular Labor Day',
    '05-27 regular Eid’l Adha',
    '06-12 regular Independence Day',
    '07-27 working Iglesia ni Cristo Anniversary',
    '08-19 working Manuel L. Quezon Day',
    '08-21 special Ninoy Aquino Day',
    '08-31 regular National Heroes Day',
    '09-08 working Feast of the Nativity of Mary',
    '11-01 special All Saints’ Day',
    '11-02 special All Souls’ Day',
    '11-30 regular Bonifacio Day',
    '12-08 special Feast of the Immaculate Conception',
    '12-24 special Christmas Eve',
    '12-25 regular Christmas Day',
    '12-30 regular Rizal Day',
    '12-31 special Last Day of the Year',
  ]);
});

test('a year without a proclamation keeps the holidays set by law and marks the rest as expected', () => {
  assert.equal(isAnnounced(2027), true);
  assert.equal(isAnnounced(2028), false);
  const year = list(2028);
  for (const firm of ['01-01 regular New Year’s Day', '04-13 regular Maundy Thursday', '04-14 regular Good Friday',
    '08-28 regular National Heroes Day', '08-21 special Ninoy Aquino Day', '12-08 special Feast of the Immaculate Conception',
    '12-31 special Last Day of the Year']) assert.ok(year.includes(firm), firm);
  assert.deepEqual(year.filter((h) => h.includes('?')), [
    '01-26 special? Chinese New Year',
    '02-25 working? EDSA People Power Anniversary',
    '02-26 regular? Eid’l Fitr',
    '04-15 special? Black Saturday',
    '05-05 regular? Eid’l Adha',
    '11-02 special? All Souls’ Day',
    '12-24 special? Christmas Eve',
  ]);
});

test('years with nothing to guess from still list the fixed holidays', () => {
  // Far ahead there is no Eid or Chinese New Year estimate
  assert.ok(list(2040).includes('12-25 regular Christmas Day'));
  assert.ok(!list(2040).some((h) => /Eid|Chinese/.test(h)));
  // A past year without its proclamation here claims nothing that is still "expected"
  assert.ok(!list(2024).some((h) => h.includes('?')));
});

test('the dates do not move with the time zone of the computer or phone', () => {
  const before = process.env.TZ;
  const expected = list(2027);
  for (const zone of ['Pacific/Kiritimati', 'Pacific/Pago_Pago', 'Asia/Manila']) {
    process.env.TZ = zone;
    assert.deepEqual(list(2027), expected, zone);
  }
  if (before === undefined) delete process.env.TZ;
  else process.env.TZ = before;
});
