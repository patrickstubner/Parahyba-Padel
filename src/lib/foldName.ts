/** Case- and accent-insensitive fold used by the spectator player filter. */
export function foldName(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

export function nameMatchesFilter(name: string, filter: string): boolean {
  const foldedFilter = foldName(filter);
  if (!foldedFilter) {
    return false;
  }
  return foldName(name).includes(foldedFilter);
}
