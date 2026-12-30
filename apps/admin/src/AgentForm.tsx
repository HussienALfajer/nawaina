import { type Agents, addAgent, changeAgent, type PanelAgent } from '@nawaina/api-client';
import { Button, Field, Notice, useOnline, weekday } from '@nawaina/web';
import { useId, useState } from 'react';
import { AmountField, Rate, rateIn } from './money.tsx';
import type { PageProps } from './pages.ts';
import { Chips } from './parts.tsx';
import { failureText } from './request.tsx';
import { Text, type TextId, textOf } from './texts.ts';
import { decimalOf } from './typed.ts';
import { useSend } from './use-send.ts';

const FIRST_HOUR = 6;
const LAST_HOUR = 24;
/** Signs without a shape that come along with a copied Arabic text, and that the server refuses. */
const plain = (text: string) => text.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '');
const hours = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, at) => from + at);

type Props = PageProps & {
  agents: Pick<Agents, 'staff' | 'share' | 'shareMost'>;
  /** Without it a new one is added. */
  agent?: PanelAgent;
  /** Whose phone confirms the cash, who may not write it down and what stays there: the owner's (D-074). */
  isOwner: boolean;
  onSaved: (agent: PanelAgent) => void;
};
/** A shop that takes cash from captains, or an office of ours that does the same. */
export function AgentForm({ agents, agent, isOwner, onSaved, onEnded }: Props) {
  const [kind, setKind] = useState<'shop' | 'office'>(agent?.staff ? 'office' : 'shop');
  const [about, setAbout] = useState({
    shop: agent?.shop ?? '',
    phone: agent?.phone ?? '',
    address: agent?.address ?? '',
    opensAt: agent?.opensAt ?? 9,
    closesAt: agent?.closesAt ?? 21,
    closedDay: agent?.closedDay ?? null,
    staffId: agent?.staff?.id ?? null,
  });
  const [whose, setWhose] = useState<'everybody' | 'own'>(
    agent && agent.ownShare !== null ? 'own' : 'everybody',
  );
  const [rate, setRate] = useState(String((agent?.ownShare ?? agents.share) / 10));
  const { send, isBusy, failure, forgetFailure } = useSend(onEnded);
  const online = useOnline();
  const set = (part: Partial<typeof about>) => {
    setAbout({ ...about, ...part });
    forgetFailure();
  };
  const isOffice = kind === 'office';
  const share = rateIn(rate);
  const isRateWrong = whose === 'own' && (share === undefined || share > agents.shareMost);
  const code = failure?.problem?.code;
  const phoneMistake =
    code === 'number_taken'
      ? 'numberOfAgent'
      : code === 'validation_failed' && isOwner
        ? 'numberWrong'
        : undefined;
  const isWhole =
    about.shop.trim().length > 1 &&
    about.address.trim().length > 1 &&
    about.phone.trim().length > 5 &&
    (!isOffice || about.staffId !== null) &&
    !isRateWrong;

  const save = async () => {
    const body = {
      ...about,
      shop: about.shop.trim(),
      address: about.address.trim(),
      staffId: isOffice ? about.staffId : null,
      ownShare: whose === 'own' ? (share ?? null) : null,
    };
    const answer = await send([agent?.id, agent?.version, body], (options) =>
      agent
        ? changeAgent({ path: { id: agent.id }, body: { ...body, version: agent.version }, ...options })
        : addAgent({ body, ...options }),
    );
    if (answer) onSaved(answer.agent);
  };
  const choose = (next: typeof kind) => {
    setKind(next);
    forgetFailure();
    // Our own office gets no share of its own money.
    if (next === 'office' && !agent) {
      setWhose('own');
      setRate('0');
    }
  };
  const people = agents.staff.some(({ id }) => id === agent?.staff?.id)
    ? agents.staff
    : [...agents.staff, ...(agent?.staff ? [agent.staff] : [])];
  return (
    <>
      {isOwner ? (
        <Labelled id="whoIsIt">
          <Chips
            label={textOf('whoIsIt')}
            choices={[
              { value: 'shop', words: <Text id="aShop" /> },
              { value: 'office', words: <Text id="anOffice" /> },
            ]}
            chosen={kind}
            onChoose={choose}
          />
        </Labelled>
      ) : (
        <Notice kind="information">
          <Text id="ownerChanges" />
        </Notice>
      )}
      {isOwner && isOffice && (
        <Labelled id="whoTakesCash" below="whoTakesCashWhat">
          <Chips
            label={textOf('whoTakesCash')}
            choices={people.map(({ id, name }) => ({ value: id, words: name }))}
            chosen={about.staffId ?? undefined}
            onChoose={(staffId) => set({ staffId })}
          />
        </Labelled>
      )}
      <Field
        label={<Text id={isOffice ? 'officeName' : 'shopName'} />}
        example={textOf(isOffice ? 'officeNameExample' : 'shopNameExample')}
        value={about.shop}
        onChange={(shop) => set({ shop: plain(shop).slice(0, 40) })}
      />
      {isOwner && (
        <Field
          kind="phone"
          label={<Text id={isOffice ? 'officePhone' : 'shopPhone'} />}
          example="0933 000 000"
          value={about.phone}
          onChange={(phone) => set({ phone: phone.slice(0, 20) })}
          error={phoneMistake && <Text id={phoneMistake} />}
        />
      )}
      <Field
        label={<Text id="shopAddress" />}
        example={textOf('shopAddressExample')}
        value={about.address}
        onChange={(address) => set({ address: plain(address).slice(0, 80) })}
      />
      <div className="fields-in-pairs">
        <Hour
          label="opens"
          value={about.opensAt}
          choices={hours(Math.min(FIRST_HOUR, about.opensAt), LAST_HOUR - 1)}
          onChange={(opensAt) => set({ opensAt, closesAt: Math.max(about.closesAt, opensAt + 1) })}
        />
        <Hour
          label="closes"
          value={about.closesAt}
          choices={hours(about.opensAt + 1, LAST_HOUR)}
          onChange={(closesAt) => set({ closesAt })}
        />
      </div>
      <Labelled id="closedDay">
        <Chips
          label={textOf('closedDay')}
          choices={[
            { value: 'none', words: <Text id="noClosedDay" /> },
            // The week begins on Saturday here.
            ...[6, 0, 1, 2, 3, 4, 5].map((day) => ({ value: String(day), words: weekday(day) })),
          ]}
          chosen={about.closedDay === null ? 'none' : String(about.closedDay)}
          onChoose={(day) => set({ closedDay: day === 'none' ? null : Number(day) })}
        />
      </Labelled>
      {isOwner && (
        <Labelled id="hisShareOfEach">
          <Chips
            label={textOf('hisShareOfEach')}
            choices={[
              {
                value: 'everybody',
                words: <Text id="likeEverybody" values={{ share: <Rate of={agents.share} /> }} />,
              },
              { value: 'own', words: <Text id="ownRate" /> },
            ]}
            chosen={whose}
            onChoose={(next) => {
              setWhose(next);
              forgetFailure();
            }}
          />
          {whose === 'own' && (
            <AmountField
              isShort
              label="theRate"
              unit="%"
              value={rate}
              isWrong={isRateWrong}
              onChange={(typed) => {
                setRate(decimalOf(typed, 3).replace(/(\.\d)\d$/, '$1'));
                forgetFailure();
              }}
            />
          )}
          {isRateWrong && (
            <p className="wrong" role="status">
              <Text id="range" values={{ least: 0, most: agents.shareMost / 10 }} />
            </p>
          )}
        </Labelled>
      )}
      {failure && !phoneMistake && (
        <Notice kind="error">
          {code === 'transition_refused' ? <Text id="agentChangedMeanwhile" /> : failureText(failure)}
        </Notice>
      )}
      <Button
        busy={isBusy}
        offline={!online}
        missing={isWhole ? undefined : <Text id="fillAbove" />}
        onPress={save}
      >
        <Text id={agent ? 'save' : 'addIt'} />
      </Button>
    </>
  );
}

const Labelled = ({ id, below, children }: { id: TextId; below?: TextId; children: React.ReactNode }) => (
  <div className="labelled">
    <span aria-hidden="true">
      <Text id={id} />
    </span>
    {children}
    {below && (
      <small className="quiet">
        <Text id={below} />
      </small>
    )}
  </div>
);

type HourProps = { label: TextId; value: number; choices: number[]; onChange: (hour: number) => void };
function Hour({ label, value, choices, onChange }: HourProps) {
  const id = useId();
  return (
    <div className="text-line">
      <label htmlFor={id}>
        <Text id={label} />
      </label>
      <select id={id} value={value} onChange={(event) => onChange(Number(event.target.value))}>
        {choices.map((hour) => (
          <option key={hour} value={hour}>
            {hour}:00
          </option>
        ))}
      </select>
    </div>
  );
}
