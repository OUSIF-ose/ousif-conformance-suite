// All cases in report order: the API cases first (OUSIF-API-001 to 009), then the negative cases.
import { northboundCases } from './northbound.mjs';
import { sharedCases } from './shared.mjs';

const rank = (id) => [id.startsWith('OUSIF-API-') ? 0 : 1, Number(id.slice(-3))];

export function allCases() {
  return [...northboundCases(), ...sharedCases()].sort((a, b) => {
    const [ga, na] = rank(a.id);
    const [gb, nb] = rank(b.id);
    return ga - gb || na - nb;
  });
}
