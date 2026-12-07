import type { Requirement } from '@/game/unlocks';
import { requirementValue } from '@/game/unlocks';
import type { Translate } from '@/i18n';
import type { Profile } from '@/state/profile';

/** «Сыграй 2 партии · 1 / 2» — что нужно, чтобы открыть режим или тему. */
export function requirementText(t: Translate, profile: Profile, req: Requirement): string {
  const value = Math.min(req.goal, requirementValue(profile, req.kind));
  return `${t(`req.${req.kind}`, { n: req.goal })} · ${t('reqProgress', { value, goal: req.goal })}`;
}

export function requirementProgress(profile: Profile, req: Requirement): number {
  return Math.min(1, requirementValue(profile, req.kind) / req.goal);
}
