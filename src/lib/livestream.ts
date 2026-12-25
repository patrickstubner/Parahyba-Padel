import { validateLivestreamUrl } from '../../functions/lib/validation.ts';

export { validateLivestreamUrl };

export function livestreamHref(value: unknown): string | null {
  const result = validateLivestreamUrl(value);
  return result.ok ? result.url : null;
}
