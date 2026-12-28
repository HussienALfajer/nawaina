// Before each test file: a file that stops or freezes a server, looks at every connection of PostgreSQL or needs its
// first, empty database gets a PostgreSQL and a routing server alone. The others share one (D-060).
import { readFileSync } from 'node:fs';
import { expect } from 'vitest';

const ALONE = /(stop|freeze)Database|routing\.(stop|freeze)|pg_stat_activity|pg_locks|nawaina\$\//;

const file = expect.getState().testPath;
if (!file) throw new Error('Vitest did not say which file it runs.');
process.env.NAWAINA_ALONE = ALONE.test(readFileSync(file, 'utf8')) ? 'true' : '';
