import { useLocale } from '@/hooks/use-locale';
import {
  ahkamProfileForEdition,
  TAJWEED_COLORS,
  TAJWEED_LABELS,
  type TajweedGroup,
} from '@/services/quran-text/rules';
import type { FollowAlongEdition } from '@/types';

export default function AhkamRuleKey({
  activeGroups,
  edition,
}: {
  activeGroups: Set<TajweedGroup>;
  edition: FollowAlongEdition;
}) {
  const { t, locale } = useLocale();
  const profile = ahkamProfileForEdition(edition);

  return (
    <ul aria-label={t.followAlong.ahkamLabel} className="ahkam-key">
      {profile.groups.map((group) => {
        const active = activeGroups.has(group);
        return (
          <li
            key={group}
            data-active={active ? 'true' : undefined}
            aria-current={active ? 'true' : undefined}
            className="ahkam-key-item"
            style={{ borderBottomColor: TAJWEED_COLORS[group] }}
          >
            {TAJWEED_LABELS[group][locale]}
          </li>
        );
      })}
    </ul>
  );
}
