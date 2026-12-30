// What the pages of applications and of captains have in common.
import type { ApplicationPaper, CaptainRow, OpenedPaper, StaffPerson, Suspension } from '@nawaina/api-client';
import { syrianDay, syrianTime } from '@nawaina/web';
import { type Kind, Pill } from './parts.tsx';
import { counted } from './rides.tsx';
import { Text, type TextId, textOf } from './texts.ts';

export type PaperKind = OpenedPaper['kind'];
/** «48 ساعة»: how long the reviewers had for this appeal, by the setting of the day it was written. */
export const timeToAnswer = ({ at, answerBy }: { at: string; answerBy: string }): string =>
  counted('hour', Math.round((Date.parse(answerBy) - Date.parse(at)) / 3_600_000));

export const paperName = (kind: PaperKind): string => textOf(`paper_${kind}` satisfies TextId);
/**
 * What the words on a paper are compared with: the car, or whose paper it is. On the identity card of the car's
 * owner stands a name that we do not know, so nothing is said there.
 */
export const standsOn = (kind: PaperKind, name: string, car?: { model: string; plate: string } | null) => {
  if (kind === 'ownerIdentityCard') return undefined;
  const isOfCar = ['carPapers', 'carPhotos', 'insurance', 'transportPermit', 'ownerConsent'].includes(kind);
  return isOfCar && car ? textOf('carOfPaper', { model: car.model, plate: car.plate }) : name;
};
/** What is on each of its pictures, in the order in which they are taken. */
export const partsOf = (kind: PaperKind): string[] => {
  const id: TextId =
    kind === 'ownerIdentityCard'
      ? 'part_identityCard'
      : kind === 'identityCard' || kind === 'drivingLicence' || kind === 'carPapers' || kind === 'carPhotos'
        ? `part_${kind}`
        : kind === 'portrait'
          ? 'part_portrait'
          : 'part_whole';
  return textOf(id).split('|');
};

const words = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('ar-SY-u-nu-latn', { timeZone: 'Asia/Damascus', ...options });
const dayInWords = words({ weekday: 'long', day: 'numeric', month: 'long' });
const dayAndYear = words({ day: 'numeric', month: 'long', year: 'numeric' });
/** `الأربعاء 30 كانون الأول`, in Syria. */
export const longDay = (moment: Date): string => dayInWords.format(moment).replace('،', '');
export const longMoment = (at: string): string => `${longDay(new Date(at))}، ${syrianTime(new Date(at))}`;
/** A day as it is printed on a paper: `20 أيار 2028`. */
export const printedDay = (date: string): string => dayAndYear.format(new Date(`${date}T12:00:00Z`));
/** The time, of today. Of another day its date. */
export const shortMoment = (at: string): string => {
  const moment = new Date(at);
  const day = syrianDay(moment);
  if (day === syrianDay(new Date())) return syrianTime(moment);
  return day === syrianDay(new Date(Date.now() - DAY)) ? textOf('yesterday') : day;
};

/** After 48 hours without an answer only the owner decides (CAP-24). */
export const mayDecide = ({ isWithOwner }: Suspension, { role }: StaffPerson): boolean =>
  !isWithOwner || role === 'owner';

const DAY = 86_400_000;
/** The number of its day in Syria, to count days between two moments. */
const dayNumber = (moment: Date): number => {
  const [day, month, year] = syrianDay(moment).split('/').map(Number) as [number, number, number];
  return Date.UTC(year, month - 1, day) / DAY;
};
/** How long somebody works with us: `منذ 7 أشهر`. */
export function since(at: string): string {
  const days = dayNumber(new Date()) - dayNumber(new Date(at));
  if (days <= 0) return textOf('sinceToday');
  const time =
    days < 30
      ? counted('day', days)
      : days < 365
        ? counted('month', Math.floor(days / 30.42))
        : counted('year', Math.floor(days / 365));
  return textOf('since', { time });
}

const STATES: Record<CaptainRow['state'], Kind> = {
  ...{ free: 'good', ride: 'info', off: 'quiet', stopped: 'bad' },
};
export const CaptainState = ({ state }: { state: CaptainRow['state'] }) => (
  <Pill kind={STATES[state]}>
    <Text id={`captain_${state}`} />
  </Pill>
);

const PAPERS: Record<ApplicationPaper['state'], Kind> = {
  accepted: 'good',
  sentBack: 'warn',
  toBring: 'warn',
  sent: 'info',
  arriving: 'warn',
  missing: 'quiet',
};
export const PaperState = ({ paper: { state, isValid } }: { paper: ApplicationPaper }) =>
  isValid ? (
    <Pill kind={PAPERS[state]}>
      <Text id={`paper_state_${state}`} />
    </Pill>
  ) : (
    <Pill kind="bad">
      <Text id="paper_state_expired" />
    </Pill>
  );

/** Of a name the first word, which the customer reads. «عبد» and «أبو» are not a name alone. */
export function namesIn(typed: string): { firstName: string; lastName: string } | undefined {
  const [first = '', ...rest] = typed.trim().split(/\s+/);
  const isHalf = ['عبد', 'أبو', 'ابو'].includes(first) && rest.length > 1;
  const firstName = isHalf ? `${first} ${rest.shift()}` : first;
  const lastName = rest.join(' ');
  return firstName && lastName ? { firstName, lastName } : undefined;
}
