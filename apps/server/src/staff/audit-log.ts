import { type Kysely, sql } from 'kysely';
import type { DB } from '../database/schema.generated.ts';
import type { TermsPage } from '../money/terms.ts';
import type { GivenRole, Permission, Role, Switched } from './roles.ts';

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
  /** Both tables whole: who charged what, and since when. */
  | ({
      action: 'aleppo_approved';
      subject: string;
      old: { table: LoggedAleppo | null };
      new: { number: number; startsAt: string; table: LoggedAleppo };
    } & By)
  /** The subject is the landmark, also for a door of it. */
  | ({ action: 'landmark_moved'; subject: string; old: LoggedPlace; new: LoggedPlace } & By)
  | ({ action: 'door_added'; subject: string; new: LoggedDoor } & By)
  | ({ action: 'door_changed'; subject: string; old: LoggedDoor; new: LoggedDoor } & By)
  | ({ action: 'area_approved'; subject: string; new: { kind: string; startsAt: string } } & By)
  /** Which ride, whose and the ID of that person, never the number itself. */
  | ({ action: 'number_shown'; subject: string; new: { ride: string; whose: string; person: string } } & By)
  /** Of an alarm, which may have no ride. Never the number, and what happened stands with the alarm. */
  | ({ action: 'alarm_number_shown'; subject: string; new: { whose: string; person: string } } & By)
  | ({ action: 'alarm_closed'; subject: string } & By)
  /** The subject is the ride. What stood there never comes here. */
  | ({
      action: 'ride_chat_read';
      subject: string;
      new: { alarm: string } | { complaint: string } | { penalty: string };
    } & By)
  /** The subject is the ride. Why, too, because here somebody looks up who gave up what belonged to a captain. */
  | ({ action: 'penalty_asked'; subject: string; new: { penalty: string } } & By)
  | ({
      action: 'penalty_kept' | 'penalty_waived';
      subject: string;
      new: { penalty: string; reason: string };
    } & By)
  /** For a customer who called so many minutes before. */
  | ({
      action: 'ride_cancelled';
      subject: string;
      new: { minutesAgo: number; costs: number; reason: string };
    } & By)
  /** The subject is the customer. */
  | ({ action: 'order_allowed'; subject: string; new: { reason: string } } & By)
  | ({ action: 'order_allowance_ended'; subject: string } & By)
  /** The subject is the ride. What was written stands with the complaint. */
  | ({
      action: 'complaint_asked' | 'complaint_closed' | 'captain_warned';
      subject: string;
      new: { complaint: string } | { signal: string };
    } & By)
  | ({ action: 'lost_item_answered' | 'lost_item_returned'; subject: string; new: { item: string } } & By)
  /** The subject is the person. Why, too: these are the lines where somebody looks up who decided what. */
  | ({ action: 'signal_asked'; subject: string; new: { signal: string } } & By)
  | ({ action: 'signal_closed'; subject: string; new: { signal: string; reason: string } } & By)
  | ({
      action: 'customer_suspended' | 'customer_restored';
      subject: string;
      new: { suspension: string; reason: string };
    } & By)
  | ({ action: 'phone_lost'; subject: string } & By)
  | TeamLine
  | PersonLine
  | MoneyLine;

/** The subject is the ID of whom it is about. No e-mail and no name. */
type TeamLine =
  | ({ action: 'staff_invited'; subject: string; new: { role: GivenRole } } & By)
  | ({ action: 'staff_role_changed'; subject: string; old: { role: Role }; new: { role: GivenRole } } & By)
  | ({ action: 'staff_new_phone' | 'staff_stopped' | 'staff_returned'; subject: string } & By)
  | ({ action: 'duty_changed'; subject: string; new: { what: 'added' | 'changed' | 'removed' } } & By)
  | ({ action: 'permission_changed'; subject: Switched; old: Given; new: Given } & By);
type Given = { role: GivenRole; isOn: boolean };

/** The subject is the ID of the application or of the captain: a name here would outlive both (INV-12). */
type PersonLine =
  | ({
      action:
        | 'application_opened'
        | 'application_corrected'
        | 'application_erased'
        | 'application_activated'
        | 'application_rejected'
        | 'applicant_number_shown'
        | 'captain_number_shown'
        | 'criminal_record_read'
        | 'interview_set'
        | 'car_changed'
        | 'car_change_rejected';
      subject: string;
    } & By)
  /** Only the IDs: what was written about a person stays where it can be erased. */
  | ({ action: 'captain_suspended' | 'captain_restored'; subject: string; new: { suspension: string } } & By)
  | ({ action: 'appeal_opened' | 'appeal_answered'; subject: string; new: { appeal: string } } & By)
  | ({
      action:
        | 'document_opened'
        | 'document_photographed'
        | 'document_accepted'
        | 'document_sent_back'
        | 'portrait_changed';
      subject: string;
      new: { document: string; kind: string };
    } & By)
  | ({ action: 'face_matched' | 'car_checked'; subject: string; new: { isDone: boolean } } & By);

/** The subject is the ID of the agent. What the shop is called and its number stay where they can be changed. */
type MoneyLine =
  | ({ action: 'agent_stopped' | 'agent_returned'; subject: string } & By)
  | ({ action: 'agent_added'; subject: string; new: AgentMoney } & By)
  | ({
      action: 'agent_changed';
      subject: string;
      old: AgentMoney;
      new: AgentMoney & { changed: AgentPart[] };
    } & By)
  | ({
      action: 'settlement_written' | 'settlement_cancelled';
      subject: string;
      new: { handover: string; amount: number };
    } & By)
  /** The subject is the captain, or the agent of a settlement. Why and how much stands with what the ID leads to. */
  | ({
      action:
        | 'correction_made'
        | 'correction_asked'
        | 'correction_approved'
        | 'correction_refused'
        | 'correction_withdrawn';
      subject: string;
      new: { correction: string };
    } & By)
  | ({ action: 'report_accepted' | 'report_refused'; subject: string; new: { report: string } } & By)
  | ({
      action: 'payout_written' | 'payout_cancelled';
      subject: string;
      new: { handover: string; amount: number };
    } & By)
  | ({ action: 'top_ups_opened' | 'top_ups_closed'; subject: 'topUpsOpen' } & By)
  | ({
      action: 'terms_announced' | 'terms_free_until' | 'terms_taken_back';
      subject: 'commissionTerms';
      old: LoggedTerms;
      new: LoggedTerms;
    } & By);
/** What counts and what comes, as the page of the panel says it. */
export type LoggedTerms = Pick<TermsPage, 'terms' | 'isFree' | 'freeUntil' | 'announced'>;

export type AgentPart = 'phone' | 'shop' | 'address' | 'hours' | 'share' | 'office';
/** What decides about money, before and after. A share of null is what everybody gets. */
type AgentMoney = { ownShare?: number | null; staffId?: string | null };

/** With the name, because the log is read long after a place was renamed. */
type LoggedPlace = { name: string; longitude: number; latitude: number };
type LoggedDoor = LoggedPlace & { isHidden: boolean };
export type LoggedAleppo = {
  points: (LoggedPlace & { landmarkId: string; taxi: number; private: number })[];
  furtherKm: number;
  penalty: number;
};
type LoggedLandmark = { name: string; nicknames: string[]; type: string; state: string };

const kindOf = (action: LogLine['action']) => {
  if (/^(landmark|door|tariff|area|aleppo)_/.test(action)) return 'city';
  if (action === 'setting_changed') return 'settings';
  if (/^(staff|permission|duty)_/.test(action)) return 'team';
  if (/^(agent|settlement|top_ups|terms|correction|report|payout)_/.test(action)) return 'money';
  return /^(signed_|link_|refused)/.test(action) ? 'access' : 'people';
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
      join
        .on((on) => on.or([on('l.action', '=', 'link_made'), on('l.kind', '=', 'team')]))
        .on(sql`about.id::text`, '=', sql.ref('l.subject')),
    )
    .leftJoin('applications as a', (join) =>
      join.on('l.kind', '=', 'people').on(sql`a.id::text`, '=', sql.ref('l.subject')),
    )
    // The captain that the application became, or whom the line names itself.
    .leftJoin('captains as k', (join) =>
      join
        .on('l.kind', 'in', ['people', 'money'])
        .on((on) =>
          on.or([on(sql`k.id::text`, '=', sql.ref('l.subject')), on('k.id', '=', on.ref('a.captain_id'))]),
        ),
    )
    .leftJoin('customers as u', (join) =>
      join.on('l.kind', '=', 'people').on(sql`u.id::text`, '=', sql.ref('l.subject')),
    )
    .leftJoin('agents as g', (join) =>
      join.on('l.kind', '=', 'money').on(sql`g.id::text`, '=', sql.ref('l.subject')),
    )
    // What a correction or a report says stands with it, and only its ID in the line.
    .leftJoin('non_payment_reports as n', (join) => join.on(sql`n.id::text`, '=', sql`l.new->>'report'`))
    .leftJoin('corrections as c', (join) =>
      join.on((on) =>
        on.or([
          on(sql`c.id::text`, '=', sql`l.new->>'correction'`),
          on('c.id', '=', on.ref('n.correction_id')),
        ]),
      ),
    )
    .leftJoin('cash_handovers as h', 'h.id', 'c.handover_id')
    // A complaint and a forgotten thing are named by their ID, and tell which ride it was.
    .leftJoin('complaints as x', (join) =>
      join.on('x.id', '=', sql<string>`coalesce(c.complaint_id, (l.new->>'complaint')::uuid)`),
    )
    .leftJoin('lost_items as i', (join) => join.on('i.id', '=', sql<string>`(l.new->>'item')::uuid`))
    .leftJoin('ride_penalties as p', (join) => join.on('p.id', '=', sql<string>`(l.new->>'penalty')::uuid`))
    .leftJoin('penalty_objections as o', 'o.penalty_id', 'p.id')
    .leftJoin('signals as s', (join) => join.on('s.id', '=', sql<string>`(l.new->>'signal')::uuid`))
    .leftJoin('rides as r', (join) =>
      join.on(
        'r.id',
        '=',
        sql<string>`coalesce(c.ride_id, x.ride_id, i.ride_id, p.ride_id,
        case when l.action = 'ride_cancelled' then l.subject::uuid end)`,
      ),
    )
    .select(['x.number as complaint', 'i.is_found', 's.short_number as signal', 'o.number as objection'])
    .select(['c.reason as corrected_why', 'c.amount as corrected', 'n.words'])
    .select(['c.kind as corrected_kind', 'h.kind as handed', 'r.number as corrected_ride'])
    .select(['a.short_number as application', 'k.short_number as captain'])
    .select(['g.short_number as agent', 'g.shop'])
    .select(
      sql<string | null>`coalesce(
        rtrim(k.first_name || ' ' || k.last_name), rtrim(u.first_name || ' ' || u.last_name),
        a.first_name || ' ' || a.last_name)`.as('person'),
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
