import {
  changePermission,
  changeTeamRole,
  inviteTeamMember,
  type NewTeamMember,
  type PermissionSwitch,
  type PermissionTable,
  readPermissions,
  readTeam,
  renewTeamPhone,
  returnTeamMember,
  stopTeamMember,
  type Team,
  type TeamMember,
} from '@nawaina/api-client';
import { Button, Field, Icon, Notice, Sheet, useOnline } from '@nawaina/web';
import { type ReactNode, useCallback, useEffect, useId, useState } from 'react';
import { shortMoment } from './captains.tsx';
import type { PageProps } from './pages.ts';
import {
  Avatar,
  Check,
  Chips,
  type Kind,
  LoadingTable,
  NotOpened,
  NotRefreshed,
  OfflineBar,
  Pill,
  TableOf,
  useToast,
} from './parts.tsx';
import { Beginning, Question } from './Question.tsx';
import { failureText } from './request.tsx';
import { counted } from './rides.tsx';
import { Text, textOf } from './texts.ts';
import { useLastAnswer } from './use-last-answer.ts';
import { useSend } from './use-send.ts';

type GivenRole = NewTeamMember['role'];
const ROLES = [
  'support',
  'phoneAgent',
  'captainReviewer',
  'accountant',
] as const satisfies readonly GivenRole[];
type Say = (words: ReactNode) => void;

/** Who works for Nawaina, and what each role may do. Only the owner is here (F073). */
export function TeamPage({ onEnded }: PageProps) {
  const sendTeam = useCallback((signal: AbortSignal) => readTeam({ signal }), []);
  const sendTable = useCallback((signal: AbortSignal) => readPermissions({ signal }), []);
  const people = useLastAnswer<Team>(sendTeam, onEnded);
  const table = useLastAnswer<PermissionTable>(sendTable, onEnded);
  const { say, toast } = useToast();
  const online = useOnline();
  return (
    <>
      <OfflineBar at={people.at} />
      {people.data ? (
        <>
          <NotRefreshed failure={people.failure} onRetry={people.again} />
          <People team={people.data} again={people.again} say={say} onEnded={onEnded} />
          {table.data ? (
            <Permissions first={table.data} again={table.again} say={say} onEnded={onEnded} />
          ) : table.failure ? (
            <NotOpened failure={table.failure} onRetry={table.again} />
          ) : (
            online && <LoadingTable />
          )}
        </>
      ) : people.failure ? (
        <NotOpened
          failure={people.failure}
          onRetry={() => {
            people.again();
            if (table.failure) table.again();
          }}
        />
      ) : (
        online && <LoadingTable />
      )}
      {toast}
    </>
  );
}

type Open = { at: 'invite' } | { at: 'link'; link: string } | { at: 'role' | 'phone'; member: TeamMember };
const STATES: Record<TeamMember['state'], { kind: Kind; words: 'works' | 'stopped' | 'invited' }> = {
  active: { kind: 'good', words: 'works' },
  stopped: { kind: 'bad', words: 'stopped' },
  invited: { kind: 'warn', words: 'invited' },
};

type PeopleProps = Pick<PageProps, 'onEnded'> & { team: Team; again: () => Promise<void>; say: Say };
function People({ team: first, again, say, onEnded }: PeopleProps) {
  const [team, setTeam] = useState(first);
  useEffect(() => setTeam(first), [first]);
  const [open, setOpen] = useState<Open>();
  const { send, isBusy, failure, forgetFailure } = useSend(onEnded);
  const online = useOnline();
  const id = useId();
  const show = (next: Open | undefined) => {
    forgetFailure();
    setOpen(next);
  };

  const change = async (member: TeamMember, what: 'stop' | 'return') => {
    const path = { id: member.id };
    const now = await send([what, member.id], (options) =>
      what === 'stop' ? stopTeamMember({ path, ...options }) : returnTeamMember({ path, ...options }),
    );
    if (!now) return;
    setTeam(now);
    say(<Text id={what === 'stop' ? 'stoppedNow' : 'returnedNow'} values={{ name: member.name }} />);
  };
  const newLink = async (member: TeamMember) => {
    const answer = await send(['phone', member.id], (options) =>
      renewTeamPhone({ path: { id: member.id }, ...options }),
    );
    if (!answer) return;
    setOpen({ at: 'link', link: answer.link });
    again();
  };
  const small = (words: ReactNode, onPress: () => void, isPlain = true) => (
    <button
      type="button"
      className={`small-button ${isPlain ? 'plain' : ''}`.trim()}
      disabled={!online || isBusy}
      onClick={onPress}
    >
      {words}
    </button>
  );

  const titles = () => {
    if (open?.at === 'invite') return <Text id="addPerson" />;
    if (open?.at === 'link') return <Text id="linkReady" />;
    if (open?.at === 'role') return <Text id="changeRoleTitle" values={{ name: open.member.name }} />;
    if (!open) return '';
    return open.member.state === 'invited' ? (
      <Text id="sendAgain" />
    ) : (
      <Text id="newPhoneTitle" values={{ name: open.member.name }} />
    );
  };
  return (
    <section className="ride-section" aria-labelledby={id}>
      <div className="section-head">
        <h2 id={id}>{counted('peopleCount', team.people.length)}</h2>
        <button type="button" className="small-button with-icon" onClick={() => show({ at: 'invite' })}>
          <Icon name="plus" />
          <Text id="addPerson" />
        </button>
      </div>
      {failure && !open && <Notice kind="error">{failureText(failure)}</Notice>}
      <TableOf
        look="people-table team-table"
        label={textOf('teamPage')}
        columns={[textOf('theName'), textOf('role'), textOf('lastSeen'), textOf('state'), '']}
        rows={team.people.map((member) => {
          const { kind, words } = STATES[member.state];
          return {
            id: member.id,
            cells: [
              <span key="name" className="person">
                <Avatar name={member.name} />
                <b>{member.name}</b>
              </span>,
              textOf(member.role),
              member.lastSeenAt ? (
                <bdi key="seen">{shortMoment(member.lastSeenAt)}</bdi>
              ) : (
                <span key="seen" className="quiet">
                  <Text id="neverSeen" />
                </span>
              ),
              <Pill key="state" kind={kind}>
                <Text id={words} />
              </Pill>,
              member.role === 'owner' ? (
                <span key="act" className="quiet">
                  {member.isYou && <Text id="you" />}
                </span>
              ) : (
                <div key="act" className="actions">
                  {small(<Text id="changeRole" />, () => show({ at: 'role', member }))}
                  {member.state !== 'stopped' &&
                    small(<Text id={member.state === 'invited' ? 'sendAgain' : 'newPhone'} />, () =>
                      show({ at: 'phone', member }),
                    )}
                  {member.state === 'stopped'
                    ? small(<Text id="returnHim" />, () => change(member, 'return'), false)
                    : small(<Text id="stopHim" />, () => change(member, 'stop'))}
                </div>
              ),
            ],
          };
        })}
        icon="team"
        nothing={<Text id="nothingHere" />}
        isLoading={false}
      />
      <Sheet isOpen={open !== undefined} title={titles()} onClose={() => show(undefined)}>
        {open?.at === 'invite' ? (
          <Invite
            onEnded={onEnded}
            onLink={(link) => {
              setOpen({ at: 'link', link });
              again();
            }}
          />
        ) : open?.at === 'link' ? (
          <Link link={open.link} />
        ) : open?.at === 'role' ? (
          <NewRole
            member={open.member}
            isBusy={isBusy}
            failure={failure}
            onChosen={async (role) => {
              const { id: member } = open.member;
              const now = await send(['role', member, role], (options) =>
                changeTeamRole({ path: { id: member }, body: { role }, ...options }),
              );
              if (!now) return;
              setTeam(now);
              show(undefined);
              say(<Text id="roleChanged" />);
            }}
          />
        ) : open ? (
          <Question
            text={<Text id={open.member.state === 'invited' ? 'sendAgainWhat' : 'newPhoneWhat'} />}
            go="makeLink"
            isBusy={isBusy}
            failure={failure}
            onGo={() => newLink(open.member)}
          />
        ) : null}
      </Sheet>
    </section>
  );
}

const RoleChoice = ({ role, onChoose }: { role: GivenRole; onChoose: (role: GivenRole) => void }) => (
  <div className="labelled">
    <span aria-hidden="true">
      <Text id="hisRole" />
    </span>
    <Chips
      label={textOf('hisRole')}
      choices={ROLES.map((value) => ({ value, words: <Text id={value} /> }))}
      chosen={role}
      onChoose={onChoose}
    />
  </div>
);

function Invite({ onLink, onEnded }: Pick<PageProps, 'onEnded'> & { onLink: (link: string) => void }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<GivenRole>('captainReviewer');
  const { send, isBusy, failure, forgetFailure } = useSend(onEnded);
  const online = useOnline();
  const code = failure?.problem?.code;
  const mistake =
    code === 'email_taken' ? 'emailTaken' : code === 'validation_failed' ? 'emailWrong' : undefined;
  const make = async () => {
    const body = { name: name.trim(), email: email.trim(), role };
    const answer = await send(body, (options) => inviteTeamMember({ body, ...options }));
    if (answer) onLink(answer.link);
  };
  return (
    <>
      <p>
        <Text id="addPersonWhat" />
      </p>
      <Field label={<Text id="hisName" />} value={name} onChange={(typed) => setName(typed.slice(0, 60))} />
      <Field
        label={<Text id="hisEmail" />}
        value={email}
        example="name@example.com"
        onChange={(typed) => {
          setEmail(typed);
          forgetFailure();
        }}
        error={mistake && <Text id={mistake} />}
      />
      <RoleChoice role={role} onChoose={setRole} />
      {failure && !mistake && <Notice kind="error">{failureText(failure)}</Notice>}
      <Button
        busy={isBusy}
        offline={!online}
        missing={name.trim() && email.trim() ? undefined : <Text id="needsNameAndEmail" />}
        onPress={make}
      >
        <Text id="makeLink" />
      </Button>
    </>
  );
}

/** Kept nowhere: whoever closes this sheet cannot read it again. */
function Link({ link }: { link: string }) {
  const [copied, setCopied] = useState<boolean>();
  const copy = () =>
    navigator.clipboard.writeText(link).then(
      () => setCopied(true),
      () => setCopied(false),
    );
  return (
    <>
      <Beginning />
      <p>
        <Text id="linkReadyWhat" />
      </p>
      <p className="link-once" dir="ltr">
        {link}
      </p>
      {copied !== undefined && (
        <Notice kind={copied ? 'success' : 'warning'}>
          <Text id={copied ? 'linkCopied' : 'linkNotCopied'} />
        </Notice>
      )}
      <Button onPress={copy}>
        <Text id="copyLink" />
      </Button>
    </>
  );
}

type NewRoleProps = Pick<Parameters<typeof Question>[0], 'isBusy' | 'failure'> & {
  member: TeamMember;
  onChosen: (role: GivenRole) => void;
};
function NewRole({ member, onChosen, ...sending }: NewRoleProps) {
  const [role, setRole] = useState(member.role as GivenRole);
  return (
    <Question text={<Text id="changeRoleWhat" />} go="changeRole" onGo={() => onChosen(role)} {...sending}>
      <RoleChoice role={role} onChoose={setRole} />
    </Question>
  );
}

const SWITCHED = [
  'followAlarms',
  'answerPeople',
  'decideComplaints',
  'readSignals',
  'suspendCustomers',
  'readRides',
  'readCaptains',
  'reviewCaptains',
  'changePlaces',
  'readMoney',
  'changeMoney',
  'correctBalances',
] as const;
const OWNERS = ['can_changePrices', 'can_readLog'] as const;

type PermissionsProps = Pick<PageProps, 'onEnded'> & {
  first: PermissionTable;
  again: () => Promise<void>;
  say: Say;
};
function Permissions({ first, again, say, onEnded }: PermissionsProps) {
  const [table, setTable] = useState(first);
  useEffect(() => setTable(first), [first]);
  const [note, setNote] = useState<
    'permissionMeanwhile' | 'seeBeforeReview' | 'reviewNeedsSee' | 'seeBeforeMoney' | 'moneyNeedsSee'
  >();
  const online = useOnline();
  const id = useId();
  const { send, isBusy, failure } = useSend(onEnded, ({ code }) => {
    if (code !== 'permission_changed') return false;
    setNote('permissionMeanwhile');
    again();
    return true;
  });
  const find = (role: GivenRole, permission: PermissionSwitch['permission']) =>
    table.switches.find((one) => one.role === role && one.permission === permission);

  const change = async (one: PermissionSwitch) => {
    const isOn = !one.isOn;
    // The database refuses it as well: whoever opens papers sees the captains.
    if (one.permission === 'reviewCaptains' && isOn && !find(one.role, 'readCaptains')?.isOn) {
      return setNote('seeBeforeReview');
    }
    if (one.permission === 'readCaptains' && !isOn && find(one.role, 'reviewCaptains')?.isOn) {
      return setNote('reviewNeedsSee');
    }
    if (one.permission === 'changeMoney' && isOn && !find(one.role, 'readMoney')?.isOn) {
      return setNote('seeBeforeMoney');
    }
    if (one.permission === 'readMoney' && !isOn && find(one.role, 'changeMoney')?.isOn) {
      return setNote('moneyNeedsSee');
    }
    setNote(undefined);
    const body = { ...one, isOn };
    const now = await send(body, (options) => changePermission({ body, ...options }));
    if (!now) return;
    setTable(now);
    say(<Text id="permissionChanged" />);
  };
  const always = (
    <span className="always">
      <Icon name="check" />
      <span className="only-heard">{textOf('always')}</span>
    </span>
  );
  const never = (
    <span className="quiet">
      <span aria-hidden="true">–</span>
      <span className="only-heard">{textOf('never')}</span>
    </span>
  );
  return (
    <section className="ride-section" aria-labelledby={id}>
      <h2 id={id}>
        <Text id="whoMay" />
      </h2>
      {note && (
        <Notice kind="warning">
          <Text id={note} />
        </Notice>
      )}
      {failure && <Notice kind="error">{failureText(failure)}</Notice>}
      <div className="card matrix" aria-busy={isBusy}>
        <table aria-labelledby={id}>
          <thead>
            <tr>
              <td />
              {(['owner', ...ROLES] as const).map((role) => (
                <th key={role} scope="col">
                  <Text id={role} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {SWITCHED.map((permission) => (
              <tr key={permission}>
                <th scope="row">
                  <Text id={`can_${permission}`} />
                  {permission === 'changeMoney' && (
                    <small className="quiet">
                      {' '}
                      <Text id="can_changeMoney_more" />
                    </small>
                  )}
                </th>
                <td>{always}</td>
                {ROLES.map((role) => {
                  const one = find(role, permission);
                  return (
                    <td key={role}>
                      {one ? (
                        <Check
                          isOn={one.isOn}
                          isOff={!online || isBusy}
                          label={textOf('permissionOf', {
                            permission: textOf(`can_${permission}`),
                            role: textOf(role),
                          })}
                          onChange={() => change(one)}
                        />
                      ) : (
                        never
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
            {OWNERS.map((words) => (
              <tr key={words}>
                <th scope="row">
                  <Text id={words} />
                </th>
                <td>{always}</td>
                {ROLES.map((role) => (
                  <td key={role}>{never}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="quiet small">
        <Text id="ownerOnly" />
      </p>
    </section>
  );
}
