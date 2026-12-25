export function isOpen(year: number, now = Date.now()) {
  return now >= Date.UTC(year - 1, 11, 26) && now < Date.UTC(year, 0, 21);
}

export function currentSeason(now = Date.now()) {
  const year = new Date(now).getUTCFullYear();
  return isOpen(year + 1, now) ? year + 1 : year;
}
