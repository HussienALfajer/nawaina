const rules = new Intl.PluralRules('ar');

/** The form that Arabic has for this many. `{count}` in it is the number. */
export function howMany(
  count: number,
  forms: { one: string; two: string; few: string; many: string },
): string {
  const rule = rules.select(count);
  const form = rule === 'one' || rule === 'two' || rule === 'few' ? forms[rule] : forms.many;
  return form.replace('{count}', String(count));
}

/** How long something still waits: in minutes, and in seconds only in the last one. */
export function timeLeft(ms: number): string {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  if (seconds > 60) {
    const minutes = { one: 'دقيقة واحدة', two: 'دقيقتان', few: '{count} دقائق', many: '{count} دقيقة' };
    return howMany(Math.ceil(seconds / 60), minutes);
  }
  const forms = { one: 'ثانية واحدة', two: 'ثانيتان', few: '{count} ثوانٍ', many: '{count} ثانية' };
  return howMany(seconds, forms);
}

const AFTER = {
  minute: { one: 'دقيقة', two: 'دقيقتين', few: '{count} دقائق', many: '{count} دقيقة' },
  second: { one: 'ثانية', two: 'ثانيتين', few: '{count} ثوانٍ', many: '{count} ثانية' },
  hour: { one: 'ساعة', two: 'ساعتين', few: '{count} ساعات', many: '{count} ساعة' },
};
/** As it stands after «قبل», «منذ» or «خلال», where two of something have another ending. */
export const minutesAfter = (minutes: number): string => howMany(minutes, AFTER.minute);
/** How long ago something was, after «قبل» or «منذ». Only what has passed in full. */
export function timeAgo(ms: number): string {
  const seconds = Math.max(1, Math.floor(ms / 1000));
  if (seconds < 60) return howMany(seconds, AFTER.second);
  const minutes = Math.floor(seconds / 60);
  return minutes < 120 ? minutesAfter(minutes) : howMany(Math.floor(minutes / 60), AFTER.hour);
}
