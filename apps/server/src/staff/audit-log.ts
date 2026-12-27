import { type Kysely, sql } from 'kysely';
import type { DB } from '../database/schema.generated.ts';
import type { Permission } from './roles.ts';

type Channel = 'panel' | 'command';
/** Who did it, and from where (INV-9). */
type By = { staffId: string; channel: Channel };

export type LogLine =
  | ({ action: 'signed_in' | 'signed_out' } & By)
  /** By whoever works on the server itself, who has no account there. */
  | { action: 'link_made'; forStaffId: string }
  | ({ action: 'refused'; permission: Permission } & By)
  /** On the page nobody asks for a reason. */
  | ({ action: 'setting_changed'; setting: string; old: unknown; new: unknown; reason?: string } & By)
  | ({ action: 'landmark_added'; subject: string; new: LoggedLandmark } & By)
  | ({
      action: 'landmark_confirmed' | 'landmark_renamed' | 'landmark_changed' | 'landmark_hidden';
      subject: string;
      old: LoggedLandmark;
      new: LoggedLandmark;
    } & By)
  | ({ action: 'tariff_approved'; subject: string; new: { number: number; startsAt: string } } & By)
  | ({ action: 'area_approved'; subject: string; new: { kind: string; startsAt: string } } & By)
  /** Which ride, whose and the ID of that person, never the number itself. */
  | ({ action: 'number_shown'; subject: string; new: { ride: string; whose: string; person: string } } & By);

type LoggedLandmark = { name: string; nicknames: string[]; type: string; state: string };

const kindOf = (action: LogLine['action']) => {
  if (/^(landmark|tariff|area)_/.test(action)) return 'city';
  if (action === 'setting_changed') return 'settings';
  return action === 'number_shown' ? 'people' : 'access';
};

/** Adds one line. In the transaction of what it is about, so that neither exists without the other. */
export async function writeLog(db: Kysely<DB>, line: LogLine): Promise<void> {
  await db
    .insertInto('audit_log')
    .values({
      kind: kindOf(line.action),
      action: line.action,
      ...('staffId' in line
        ? { staff_id: line.staffId, channel: line.channel }
        : { staff_id: null, channel: 'command' }),
      ...(line.action === 'link_made' && { subject: line.forStaffId }),
      ...(line.action === 'refused' && { subject: line.permission }),
      ...(line.action === 'setting_changed' && { subject: line.setting, reason: line.reason }),
      ...('subject' in line && { subject: line.subject }),
      ...('old' in line && { old: JSON.stringify(line.old) }),
      ...('new' in line && { new: JSON.stringify(line.new) }),
    })
    .execute();
}

const PAGE = 50;

/** Newest first. A page begins below the last line of the one before it, so that new lines shift nothing. */
export async function readLog(
  db: Kysely<DB>,
  { kind, who, before }: { kind?: string | undefined; who?: string | undefined; before?: string | undefined },
) {
  const rows = await db
    .selectFrom('audit_log as l')
    .leftJoin('staff as by', 'by.id', 'l.staff_id')
    .leftJoin('staff as about', (join) =>
      join.on('l.action', '=', 'link_made').on(sql`about.id::text`, '=', sql.ref('l.subject')),
    )
    .select([
      'l.id',
      'l.happened_at',
      'l.staff_id',
      'by.name as by_name',
      'l.channel',
      'l.kind',
      'l.action',
      'l.subject',
      'about.name as about_name',
      'l.old',
      'l.new',
      'l.reason',
    ])
    .$if(kind !== undefined, (query) => query.where('l.kind', '=', kind as string))
    .$if(who !== undefined, (query) => query.where('l.staff_id', '=', who as string))
    .$if(before !== undefined, (query) => query.where('l.id', '<', before as string))
    .orderBy('l.id', 'desc')
    .limit(PAGE + 1)
    .execute();
  const page = rows.slice(0, PAGE);
  return { rows: page, next: rows.length > PAGE ? (page.at(-1)?.id ?? null) : null };
}
