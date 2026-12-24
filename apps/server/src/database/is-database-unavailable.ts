const NETWORK = new Set(['ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'EPIPE', 'ENOTFOUND', 'EHOSTUNREACH']);

// PostgreSQL's own codes: 08 connection lost, 57P01 to 57P03 shutting down or starting up,
// 53300 too many connections, 57014 a statement that passed its time limit, 40001 and 40P01 a
// transaction that was ended because of another one at the same moment.
const POSTGRES = /^(?:08...|57P0[123]|53300|57014|40001|40P01)$/;

// The driver reports these without any code.
const DRIVER =
  /^(?:Connection terminated|timeout exceeded when trying to connect|Query read timeout|Client has encountered a connection error)/;

/** Whether the database could not do it just now and the same request may succeed, unlike a query that is wrong. */
export function isDatabaseUnavailable(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const { code } = error as { code?: unknown };
  if (typeof code === 'string' && (NETWORK.has(code) || POSTGRES.test(code))) return true;
  return DRIVER.test(error.message);
}
