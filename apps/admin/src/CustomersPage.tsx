import { type CustomerList, findCustomers } from '@nawaina/api-client';
import { Field, useOnline } from '@nawaina/web';
import { useCallback, useEffect, useState } from 'react';
import { useKept } from './kept.ts';
import type { PersonalPageProps } from './pages.ts';
import {
  Avatar,
  LoadingTable,
  NotOpened,
  NotRefreshed,
  OfflineBar,
  Pill,
  RowLink,
  TableOf,
} from './parts.tsx';
import { Text, textOf } from './texts.ts';
import { useLastAnswer } from './use-last-answer.ts';

/** Until somebody has stopped typing, in milliseconds. */
const TYPING = 300;

export const CustomerState = ({ isSuspended }: { isSuspended: boolean }) => (
  <Pill kind={isSuspended ? 'warn' : 'good'}>
    <Text id={isSuspended ? 'isSuspended' : 'works'} />
  </Pill>
);

/** «الزبائن»: somebody who calls is found by name or number. Before that, those who are suspended (AC-6). */
export function CustomersPage({ onEnded }: PersonalPageProps) {
  const [typed, setTyped] = useKept('find customer', '');
  const [find, setFind] = useState(typed.trim());
  const online = useOnline();
  useEffect(() => {
    const timer = setTimeout(() => setFind(typed.trim()), TYPING);
    return () => clearTimeout(timer);
  }, [typed]);
  const read = useCallback(
    (signal: AbortSignal) => findCustomers({ query: find ? { find } : {}, signal }),
    [find],
  );
  const { data, at, failure, again, isLoading, isOfAnother } = useLastAnswer<CustomerList>(read, onEnded);
  return (
    <>
      <OfflineBar at={at} />
      <div className="find-line">
        <Field
          label={<Text id="findCustomer" />}
          icon="search"
          value={typed}
          example={textOf('findCustomerExample')}
          onChange={(value) => setTyped(value.slice(0, 80))}
        />
      </div>
      {data && !(isOfAnother && failure) ? (
        <>
          <NotRefreshed failure={failure} onRetry={again} />
          {!find && data.customers.length > 0 && (
            <p className="quiet">
              <Text id="suspendedCustomers" />
            </p>
          )}
          <TableOf
            look="people-table"
            label={textOf('customersPage')}
            columns={(['theCustomer', 'hisRides', 'itsState'] as const).map((id) => textOf(id))}
            rows={data.customers.map(({ id, name, rides, isSuspended }) => ({
              id,
              cells: [
                <RowLink key="name" to={`/customers/${id}`}>
                  <span className="person">
                    <Avatar name={name} />
                    <b>{name}</b>
                  </span>
                </RowLink>,
                rides,
                <CustomerState key="state" isSuspended={isSuspended} />,
              ],
            }))}
            icon="account"
            nothing={<Text id={find ? 'noCustomerFound' : 'noSuspendedCustomer'} />}
            nothingWhat={<Text id={find ? 'noCustomerFoundWhat' : 'noSuspendedCustomerWhat'} />}
            isLoading={isLoading || isOfAnother}
          />
        </>
      ) : failure ? (
        <NotOpened failure={failure} onRetry={again} />
      ) : (
        online && <LoadingTable />
      )}
    </>
  );
}
