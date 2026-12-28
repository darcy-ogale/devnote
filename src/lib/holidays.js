// Nationwide holidays in the Philippines. City and provincial holidays are not listed.
//
// kind: 'regular' and 'special' (non-working) are days off, paid differently. On a 'working' day
// (special working day) work and classes go on.
// tentative: expected, but not announced yet.

// Years whose yearly proclamation is written in below: No. 1006 for 2026, No. 1427 for 2027.
// When Malacañang announces the next one, check that year's days and add it here.
const ANNOUNCED = [2026, 2027];

// Eid'l Fitr and Eid'l Adha follow the moon and get their own proclamation each time, so a date is an
// estimate until then. Once one is declared, correct it here and add its year to EID_DECLARED.
const EID = {
  2026: ['03-20', '05-27'],
  2027: ['03-10', '05-17'],
  2028: ['02-26', '05-05'],
  2029: ['02-14', '04-24'],
  2030: ['02-04', '04-13'],
  2031: ['01-24', '04-02'],
};
const EID_DECLARED = [2026];
const CHINESE_NEW_YEAR = { 2026: '02-17', 2027: '02-06', 2028: '01-26', 2029: '02-13', 2030: '02-03', 2031: '01-23' };

// All in UTC, so that the time zone of the computer or phone cannot move a date.
const DAY = 86400000;
const monthDay = (time) => new Date(time).toISOString().slice(5, 10);

function easter(year) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const n = h + l - 7 * Math.floor((a + 11 * h + 22 * l) / 451) + 114;
  return Date.UTC(year, Math.floor(n / 31) - 1, (n % 31) + 1);
}

function lastMondayOfAugust(year) {
  const end = Date.UTC(year, 7, 31);
  return end - ((new Date(end).getUTCDay() + 6) % 7) * DAY;
}

export const isAnnounced = (year) => ANNOUNCED.includes(year);

/** The holidays of one year, by date: `{ date: 'YYYY-MM-DD', kind, name, tentative? }`. */
export function holidaysIn(year) {
  const found = [];
  const add = (day, kind, name, tentative) => {
    if (day) found.push({ date: `${year}-${day}`, kind, name, ...(tentative && { tentative }) });
  };
  const sunday = easter(year);

  // Set by law, every year
  add('01-01', 'regular', 'New Year’s Day');
  add(monthDay(sunday - 3 * DAY), 'regular', 'Maundy Thursday');
  add(monthDay(sunday - 2 * DAY), 'regular', 'Good Friday');
  add('04-09', 'regular', 'Araw ng Kagitingan');
  add('05-01', 'regular', 'Labor Day');
  add('06-12', 'regular', 'Independence Day');
  add(monthDay(lastMondayOfAugust(year)), 'regular', 'National Heroes Day');
  add('11-30', 'regular', 'Bonifacio Day');
  add('12-25', 'regular', 'Christmas Day');
  add('12-30', 'regular', 'Rizal Day');
  add(EID[year]?.[0], 'regular', 'Eid’l Fitr', !EID_DECLARED.includes(year));
  add(EID[year]?.[1], 'regular', 'Eid’l Adha', !EID_DECLARED.includes(year));
  add('08-21', 'special', 'Ninoy Aquino Day');
  add('11-01', 'special', 'All Saints’ Day');
  add('12-08', 'special', 'Feast of the Immaculate Conception');
  add('12-31', 'special', 'Last Day of the Year');
  add('01-23', 'working', 'First Philippine Republic Day'); // Republic Act 11014
  add('07-27', 'working', 'Iglesia ni Cristo Anniversary'); // Republic Act 9645
  add('08-19', 'working', 'Manuel L. Quezon Day'); // Republic Act 6741: a day off in Quezon City, Quezon and Aurora
  add('09-08', 'working', 'Feast of the Nativity of Mary'); // Republic Act 11370

  // Declared one year at a time. An earlier year without its proclamation here goes without them.
  if (year >= ANNOUNCED[0]) {
    const expected = !isAnnounced(year);
    add(CHINESE_NEW_YEAR[year], 'special', 'Chinese New Year', expected);
    add(monthDay(sunday - DAY), 'special', 'Black Saturday', expected);
    add('11-02', 'special', 'All Souls’ Day', expected);
    add('12-24', 'special', 'Christmas Eve', expected);
    add('02-25', 'working', 'EDSA People Power Anniversary', expected);
  }
  return found.sort((a, b) => a.date.localeCompare(b.date));
}
