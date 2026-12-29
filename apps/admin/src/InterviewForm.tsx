import type { Application } from '@nawaina/api-client';
import { Field, syrianTime } from '@nawaina/web';
import { useState } from 'react';
import { longDay } from './captains.tsx';
import { Chips } from './parts.tsx';
import { Question } from './Question.tsx';
import type { Failure } from './request.tsx';
import { Text, textOf } from './texts.ts';

const DAY = 86_400_000;
const HOURS = ['09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00'];
/** The next seven, from the day of the server. */
const daysFrom = (today: string) =>
  Array.from({ length: 7 }, (_, ahead) =>
    new Date(Date.parse(`${today}T00:00:00Z`) + ahead * DAY).toISOString().slice(0, 10),
  );
/** Syria has no summer time since 2022. */
const momentOf = (day: string, hour: string) => new Date(`${day}T${hour}:00+03:00`);

type Props = {
  application: Application;
  isBusy: boolean;
  failure: Failure | undefined;
  onChosen: (chosen: { at: string; note: string | null }) => void;
};
export function InterviewForm({ application, isBusy, failure, onChosen }: Props) {
  const { today, interview, officeAddress } = application;
  const days = daysFrom(today);
  const before = interview && new Date(interview.at);
  const [day, setDay] = useState(
    () =>
      days.find((one) => before && momentOf(one, syrianTime(before)).getTime() === before.getTime()) ??
      (days[1] as string),
  );
  const [hour, setHour] = useState(() => {
    const now = before && syrianTime(before);
    return now && HOURS.includes(now) ? now : '10:00';
  });
  const [note, setNote] = useState(interview?.note ?? '');
  const at = momentOf(day, hour);
  return (
    <Question
      text={
        <>
          <Text id="whenMeetWhat" values={{ address: officeAddress }} />
          {application.face && (
            <>
              {' '}
              <Text id="faceAgain" />
            </>
          )}
        </>
      }
      go="sendAppointment"
      missing={at.getTime() <= Date.now() ? <Text id="hourPassed" /> : undefined}
      isBusy={isBusy}
      failure={failure}
      onGo={() => onChosen({ at: at.toISOString(), note: note.trim() || null })}
    >
      <div className="labelled">
        <span aria-hidden="true">
          <Text id="dayLabel" />
        </span>
        <Chips
          label={textOf('dayLabel')}
          choices={days.map((value) => ({ value, words: longDay(momentOf(value, '12:00')) }))}
          chosen={day}
          onChoose={setDay}
        />
      </div>
      <div className="labelled">
        <span aria-hidden="true">
          <Text id="hour" />
        </span>
        <Chips
          label={textOf('hour')}
          choices={HOURS.map((value) => ({ value, words: value }))}
          chosen={hour}
          onChoose={setHour}
        />
      </div>
      <Field
        label={<Text id="noteBefore" />}
        example={textOf('noteBeforeExample')}
        value={note}
        onChange={(typed) => setNote(typed.slice(0, 200))}
      />
    </Question>
  );
}
