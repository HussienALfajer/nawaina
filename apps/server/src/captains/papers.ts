import { z } from 'zod';

/**
 * What an applicant brings, in the order in which it is looked at: how many pictures it has, and which day
 * is printed on it. The database decides with the same table (`papers_needed` and `is_paper_valid`).
 */
export const PAPERS = {
  portrait: { pictures: 1, day: null },
  identityCard: { pictures: 2, day: 'ends' },
  drivingLicence: { pictures: 2, day: 'ends' },
  criminalRecord: { pictures: 1, day: 'issued' },
  carPapers: { pictures: 2, day: null },
  insurance: { pictures: 1, day: 'ends' },
  carPhotos: { pictures: 4, day: null },
  transportPermit: { pictures: 1, day: 'ends' },
  ownerConsent: { pictures: 1, day: null },
  ownerIdentityCard: { pictures: 2, day: null },
} as const satisfies Record<string, { pictures: number; day: 'ends' | 'issued' | null }>;
export const PaperKind = z.enum(Object.keys(PAPERS) as [keyof typeof PAPERS, ...(keyof typeof PAPERS)[]]);
export type PaperKind = z.infer<typeof PaperKind>;

/** What only the staff photograph. Nobody looks at it again, so it is accepted at once. */
export const OfficePaper = z.enum(['agreement', 'signedConsent']);
export const DocumentKind = z.enum([...PaperKind.options, ...OfficePaper.options]);
export type DocumentKind = z.infer<typeof DocumentKind>;

export const isOfficePaper = (kind: string): boolean => kind in OfficePaper.enum;
export const picturesOf = (kind: DocumentKind): number =>
  kind in PAPERS ? PAPERS[kind as PaperKind].pictures : 1;
export const dayOn = (kind: DocumentKind) => (kind in PAPERS ? PAPERS[kind as PaperKind].day : null);

/** They go with the car: another plate makes them worthless. */
export const CAR_PAPERS = [
  ...([
    'carPapers',
    'carPhotos',
    'insurance',
    'transportPermit',
    'ownerConsent',
    'ownerIdentityCard',
  ] as const),
] satisfies PaperKind[];
/** What a captain who works sends again: whatever ends, and the portrait. Everything else goes with another car. */
export const RENEWABLE = [
  ...(['portrait', 'identityCard', 'drivingLicence', 'insurance', 'transportPermit'] as const),
] satisfies PaperKind[];
export const DATED = RENEWABLE.filter((kind) => kind !== 'portrait');
/** What a new application takes from a rejected one: always, and only for the same car (D-065). */
export const TAKEN_OVER = ['portrait', 'identityCard', 'drivingLicence'] satisfies PaperKind[];
export const TAKEN_OVER_WITH_THE_CAR = CAR_PAPERS.filter((kind) => kind !== 'carPhotos');

export const PORTRAIT_BYTES = 200 * 1024;
export const PICTURE_BYTES = 600 * 1024;

/**
 * What somebody agrees to on their phone, by the day it was written. The app shows the newest one and sends its
 * version. An old one stays here, because it says what somebody agreed to then (INV-12). In the office the same
 * version is ticked for them, or signed on paper.
 */
export const JOINING_CONSENT = '2026-12-29';
export const JOINING_CONSENTS: Readonly<Record<string, string>> = {
  [JOINING_CONSENT]: 'توافق أن تحفظ نوينا بياناتك وصور أوراقك لتراجع طلبك.',
};
export const CRIMINAL_RECORD_CONSENT = '2026-12-29';
export const CRIMINAL_RECORD_CONSENTS: Readonly<Record<string, string>> = {
  [CRIMINAL_RECORD_CONSENT]: 'أوافق أن تحفظ نوينا صورة هذه الورقة لهذا السبب فقط.',
};
