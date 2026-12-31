import type { FollowAlongEdition } from '@/types';

import type { AyahData } from './types';
import { wordSpans } from './words';

export type TajweedGroup =
  | 'madd'
  | 'ghunnah'
  | 'qalqalah'
  | 'idgham'
  | 'ikhfa'
  | 'iqlab'
  | 'hamz'
  | 'taqlil'
  | 'lam_raa'
  | 'wasl'
  | 'shams'
  | 'silent';

export interface RiwayaAhkamProfile {
  edition: FollowAlongEdition;
  groups: readonly TajweedGroup[];
  precedence: readonly TajweedGroup[];
  ruleToGroup: Readonly<Record<string, TajweedGroup>>;
}

export const TAJWEED_RULE_GROUPS: Readonly<Record<string, TajweedGroup>> = {
  madd_2: 'madd',
  madd_246: 'madd',
  madd_6: 'madd',
  madd_muttasil: 'madd',
  madd_munfasil: 'madd',
  ghunnah: 'ghunnah',
  qalqalah: 'qalqalah',
  idghaam_ghunnah: 'idgham',
  idghaam_no_ghunnah: 'idgham',
  idghaam_shafawi: 'idgham',
  idghaam_mutajanisayn: 'idgham',
  idghaam_mutaqaribayn: 'idgham',
  ikhfa: 'ikhfa',
  ikhfa_shafawi: 'ikhfa',
  iqlab: 'iqlab',
  hamzat_wasl: 'wasl',
  lam_shamsiyyah: 'shams',
  silent: 'silent',
};

export const WARSH_RULE_GROUPS: Readonly<Record<string, TajweedGroup>> = {
  madd_muttasil: 'madd',
  madd_munfasil: 'madd',
  madd_lazim: 'madd',
  madd_arid_lissukun: 'madd',
  madd_leen: 'madd',
  madd_silah: 'madd',
  madd_badal: 'madd',
  madd_mim_al_jam: 'madd',
  madd_leen_mahmuz: 'madd',
  madd_yaa_zawaid: 'madd',
  ghunnah_mushaddadah: 'ghunnah',
  qalqala_sughra: 'qalqalah',
  qalqala_kubra: 'qalqalah',
  qalqala_akbar: 'qalqalah',
  idgham_bi_ghunnah: 'idgham',
  idgham_bila_ghunnah: 'idgham',
  idgham_shafawi: 'idgham',
  idgham_mutajanisayn_kamil: 'idgham',
  idgham_mutajanisayn_naqis: 'idgham',
  idgham_mutaqaribayn: 'idgham',
  ikhfaa: 'ikhfa',
  ikhfaa_shafawi: 'ikhfa',
  iqlab: 'iqlab',
  naql: 'hamz',
  ibdal_hamza: 'hamz',
  tashil: 'hamz',
  taqlil: 'taqlil',
  imala: 'taqlil',
  warsh_lam_taghliz: 'lam_raa',
  warsh_raa_tarqeeq: 'lam_raa',
};

export const AHKAM_GROUPS: readonly TajweedGroup[] = [
  'madd',
  'ghunnah',
  'qalqalah',
  'idgham',
  'ikhfa',
  'iqlab',
];

export const WARSH_AHKAM_GROUPS: readonly TajweedGroup[] = [
  ...AHKAM_GROUPS,
  'hamz',
  'taqlil',
  'lam_raa',
];

const WARSH_AHKAM_PRECEDENCE: readonly TajweedGroup[] = [
  'taqlil',
  'hamz',
  'lam_raa',
  'qalqalah',
  'iqlab',
  'ikhfa',
  'idgham',
  'ghunnah',
  'madd',
];

const HAFS_PROFILE: RiwayaAhkamProfile = {
  edition: 'hafs',
  groups: AHKAM_GROUPS,
  precedence: AHKAM_GROUPS,
  ruleToGroup: TAJWEED_RULE_GROUPS,
};

const WARSH_PROFILE: RiwayaAhkamProfile = {
  edition: 'warsh',
  groups: WARSH_AHKAM_GROUPS,
  precedence: WARSH_AHKAM_PRECEDENCE,
  ruleToGroup: WARSH_RULE_GROUPS,
};

const AHKAM_SET: ReadonlyMap<FollowAlongEdition, ReadonlySet<TajweedGroup>> = new Map([
  ['hafs', new Set(AHKAM_GROUPS)],
  ['warsh', new Set(WARSH_AHKAM_GROUPS)],
]);

export function ahkamProfileForEdition(edition: FollowAlongEdition): RiwayaAhkamProfile {
  return edition === 'warsh' ? WARSH_PROFILE : HAFS_PROFILE;
}

export function isAhkamGroup(
  group: TajweedGroup,
  edition: FollowAlongEdition = 'hafs',
): boolean {
  return Boolean(AHKAM_SET.get(edition)?.has(group));
}

export const TAJWEED_LABELS: Readonly<Record<TajweedGroup, { ar: string; en: string }>> = {
  madd: { ar: 'مد', en: 'Madd' },
  ghunnah: { ar: 'غنة', en: 'Ghunnah' },
  qalqalah: { ar: 'قلقلة', en: 'Qalqalah' },
  idgham: { ar: 'إدغام', en: 'Idgham' },
  ikhfa: { ar: 'إخفاء', en: 'Ikhfa' },
  iqlab: { ar: 'إقلاب', en: 'Iqlab' },
  hamz: { ar: 'نقل وإبدال', en: 'Naql & Ibdal' },
  taqlil: { ar: 'تقليل وإمالة', en: 'Taqlil & Imala' },
  lam_raa: { ar: 'تغليظ وترقيق', en: 'Lam & Raa' },
  wasl: { ar: 'وصل', en: 'Wasl' },
  shams: { ar: 'شمسية', en: 'Shamsiyyah' },
  silent: { ar: 'صامت', en: 'Silent' },
};

export const TAJWEED_COLORS: Readonly<Record<TajweedGroup, string>> = {
  madd: 'var(--tajweed-madd, #c07a0e)',
  ghunnah: 'var(--tajweed-ghunnah, #1e7f7a)',
  qalqalah: 'var(--tajweed-qalqalah, #b93838)',
  idgham: 'var(--tajweed-idgham, #5b4bb3)',
  ikhfa: 'var(--tajweed-ikhfa, #2463a8)',
  iqlab: 'var(--tajweed-iqlab, #9f4687)',
  hamz: 'var(--tajweed-hamz, #2e6e18)',
  taqlil: 'var(--tajweed-taqlil, #a84208)',
  lam_raa: 'var(--tajweed-lam-raa, #1d4f91)',
  wasl: 'var(--tajweed-wasl, #76808f)',
  shams: 'var(--tajweed-shams, #8c7a26)',
  silent: 'var(--tajweed-silent, #6d7582)',
};

export function ruleGroup(
  rule: string | null | undefined,
  edition: FollowAlongEdition = 'hafs',
): TajweedGroup | null {
  if (!rule) return null;
  return ahkamProfileForEdition(edition).ruleToGroup[rule] ?? null;
}

export function ruleGroupsForWord(
  chars: readonly { rule?: string | null; rules?: readonly string[] }[],
  edition: FollowAlongEdition = 'hafs',
): Set<TajweedGroup> {
  const groups = new Set<TajweedGroup>();
  for (const char of chars) {
    const candidates =
      char.rules && char.rules.length > 0 ? char.rules : char.rule ? [char.rule] : [];
    for (const candidate of candidates) {
      const group = ruleGroup(candidate, edition);
      if (group && isAhkamGroup(group, edition)) groups.add(group);
    }
  }
  return groups;
}

export interface AyahChar {
  ch: string;
  rule: string | null;
  rules: readonly string[];
}

function pickWinningRule(rules: readonly string[], edition: FollowAlongEdition): string | null {
  if (rules.length === 0) return null;
  if (edition === 'hafs' || rules.length === 1) return rules[rules.length - 1] ?? null;

  const profile = ahkamProfileForEdition(edition);
  let bestRule = rules[0] ?? null;
  let bestRank = Number.MAX_SAFE_INTEGER;
  for (const rule of rules) {
    const group = profile.ruleToGroup[rule];
    const rank = group ? profile.precedence.indexOf(group) : -1;
    const effective = rank >= 0 ? rank : Number.MAX_SAFE_INTEGER;
    if (effective < bestRank) {
      bestRule = rule;
      bestRank = effective;
    }
  }
  return bestRule;
}

export function ayahChars(ayah: AyahData, edition: FollowAlongEdition = 'hafs'): AyahChar[] {
  const rulesAt: string[][] = Array.from({ length: ayah.t.length }, () => []);
  for (const [rule, start, end] of ayah.r) {
    for (let i = Math.max(0, start); i < Math.min(end, ayah.t.length); i++) {
      if (!rulesAt[i].includes(rule)) rulesAt[i].push(rule);
    }
  }
  return Array.from(ayah.t, (ch, i) => ({
    ch,
    rule: pickWinningRule(rulesAt[i], edition),
    rules: rulesAt[i],
  }));
}

export interface AyahWordChars {
  storedIndex: number;
  chars: AyahChar[];
}

export function ayahWordChars(
  ayah: AyahData,
  edition: FollowAlongEdition = 'hafs',
): AyahWordChars[] {
  const chars = ayahChars(ayah, edition);
  return wordSpans(ayah.t).map(({ start, end }, pos) => ({
    storedIndex: pos + 1,
    chars: chars.slice(start, end),
  }));
}
