const clock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Damascus',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** The hour in Syria, whatever the clock of this computer is set to (ADR-0005 point 6). */
export const syrianTime = (moment: Date): string => clock.format(moment);

const day = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Damascus',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

/** The day in Syria: `24/12/2026`. */
export const syrianDay = (moment: Date): string => day.format(moment);
