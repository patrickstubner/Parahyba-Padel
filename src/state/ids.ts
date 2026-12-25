const ID_SAFE = /[^A-Za-z0-9_-]/g;

export function makeId(prefix: string, index: number): string {
  const safePrefix = prefix.replace(ID_SAFE, '').slice(0, 12) || 'id';
  return `${safePrefix}${index}`;
}

export function nextPlayerId(existing: readonly string[]): string {
  let index = existing.length + 1;
  let candidate = makeId('p', index);
  const used = new Set(existing);
  while (used.has(candidate)) {
    index += 1;
    candidate = makeId('p', index);
  }
  return candidate;
}

export function nextGroupId(existing: readonly string[]): string {
  let index = existing.length + 1;
  let candidate = makeId('g', index);
  const used = new Set(existing);
  while (used.has(candidate)) {
    index += 1;
    candidate = makeId('g', index);
  }
  return candidate;
}

export function todayIso(now = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
