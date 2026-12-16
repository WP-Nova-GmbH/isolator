import { GAP_MARKER } from '@isolator/document-kinds';

/**
 * A fact the draft doesn't know: `[[TODO: what is missing]]`. The caller words `what` in the
 * draft's language; the marker stays the same, so the API refuses to confirm the version until the
 * Member has filled it in.
 */
export function gap(what: string): string {
  return `${GAP_MARKER} ${what}]]`;
}
