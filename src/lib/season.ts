export type LockDates = Record<number, string>;

// Lock dates are inclusive UTC calendar days.
export function lockDate(year: number, dates: LockDates = {}) {
  return dates[year] ?? (year === 2027 ? "2027-01-11" : `${year}-01-20`);
}

export function isOpen(year: number, now = Date.now(), dates: LockDates = {}) {
  return now >= Date.UTC(year - 1, 11, 26) && now < Date.parse(lockDate(year, dates)) + 86_400_000;
}

export function currentSeason(now = Date.now()) {
  const year = new Date(now).getUTCFullYear();
  return now >= Date.UTC(year, 11, 26) ? year + 1 : year;
}
