// `node dist/ledger-check.js`, for people `pnpm ledger:check`: does every balance equal its lines?
// Ends with 0 when it does and with 1 when it does not, or when that could not be found out.
import { isDatabaseUnavailable } from './database/is-database-unavailable.ts';
import { requiredSetting } from './environment.ts';
import { checkLedger, connectForCheck, type Difference } from './ledger/check.ts';

/** Minor units as pounds, without a floating point on the way. */
function pounds(amount: number): string {
  const digits = String(Math.abs(amount)).padStart(3, '0');
  return `${amount < 0 ? '-' : ''}${digits.slice(0, -2)}.${digits.slice(-2)} SYP`;
}

function inWords(difference: Difference): string {
  if (difference.what === 'entry') {
    const { entryId, sum, lines } = difference;
    return `Entry ${entryId}: ${lines} lines that add up to ${pounds(sum)} instead of zero`;
  }
  const { account, stored, fromLines } = difference;
  const saved = stored === null ? 'no stored balance' : `the stored balance is ${pounds(stored)}`;
  return `Account ${account.kind} of ${account.ownerId}: ${saved}, its lines add up to ${pounds(fromLines)}`;
}

try {
  const client = await connectForCheck(requiredSetting('DATABASE_URL'));
  try {
    const { accounts, entries, differences } = await checkLedger(client);
    const counted = `${accounts} accounts and ${entries} entries`;
    if (differences.length === 0) {
      console.log(`✓ Looked at ${counted}. Every balance equals its lines, and every entry adds up to zero.`);
    } else {
      console.error(`✗ Looked at ${counted}. ${differences.length} wrong; nothing was changed:`);
      for (const difference of differences) console.error(`  ${inWords(difference)}`);
      process.exitCode = 1;
    }
  } finally {
    await client.end();
  }
} catch (error) {
  if (!isDatabaseUnavailable(error)) throw error;
  console.error('✗ The database does not answer, so nothing was checked. Is `pnpm start` running?');
  process.exitCode = 1;
}
