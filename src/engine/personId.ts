/** Real person behind a player record, resolving substitution aliases and linked multi-group entries. */
export function personOf(playerId: string): string {
  const match = /^sub-(\d+)--([A-Za-z0-9_-]+)--(.+)$/.exec(playerId);
  const base = match && match[1] && match[2] && match[3] ? match[2] : playerId;
  const linked = base.replace(/__mg\d+$/, '');
  return linked.length > 0 ? linked : base;
}
