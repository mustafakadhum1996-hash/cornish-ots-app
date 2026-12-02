import type { CardAttribute } from '../types';

export function AttributeBadge({ attribute }: { attribute: CardAttribute }) {
  return <span className={`attr-pill attr-${attribute}`}>{attribute}</span>;
}
