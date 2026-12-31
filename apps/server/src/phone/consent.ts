/**
 * What a customer agrees to, by the day it was written. The apps show the newest one and send its
 * version. An old one stays here: it says what somebody agreed to then (INV-12), and an installed app
 * may still send it.
 */
export const CONSENTS: Readonly<Record<string, string>> = {
  '2026-12-26': 'أوافق أن تحفظ نوينا بياناتي ورحلاتي لتقديم الخدمة.',
  // The same sentence. What we keep and how long says more than before: chats, complaints, calls, and after a deletion.
  '2026-12-31': 'أوافق أن تحفظ نوينا بياناتي ورحلاتي لتقديم الخدمة.',
};
/** Whoever agreed to an older one is asked again. */
export const NEWEST_CONSENT = '2026-12-31';
