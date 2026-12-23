const NETWORK = new Set(['ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'EPIPE', 'ENOTFOUND', 'EHOSTUNREACH']);

// PostgreSQL's own codes: 08 connection lost, 57P01 to 57P03 shutting down or starting up,
// 53300 too many connections, 57014 a statement that passed its time limit.
const POSTGRES = /^(?:08...|57P0[123]|53300|57014)$/;

// The driver reports these without any code.
const DRIVER =
  /^(?:Connection terminated|timeout exceeded when trying to connect|Query read timeout|Client has encountered a connection error)/;

/** Whether the database could not be used at all, unlike a query that is wrong. */
export function isDatabaseUnavailable(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const { code } = error as { code?: unknown };
  if (typeof code === 'string' && (NETWORK.has(code) || POSTGRES.test(code))) return true;
  return DRIVER.test(error.message);
}
