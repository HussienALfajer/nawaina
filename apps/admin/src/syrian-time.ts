const clock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Damascus',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** The hour in Syria, whatever the clock of this computer is set to (ADR-0005 point 6). */
export const syrianTime = (moment: Date): string => clock.format(moment);
