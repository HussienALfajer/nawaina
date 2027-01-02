import type { StaffPerson } from '@nawaina/api-client';
import type { IconName } from '@nawaina/web';
import type { ComponentType } from 'react';
import { AgentPage } from './AgentPage.tsx';
import { AlarmPage } from './AlarmPage.tsx';
import { AlarmsPage } from './AlarmsPage.tsx';
import { ApplicationPage } from './ApplicationPage.tsx';
import { BordersPage } from './BordersPage.tsx';
import { CaptainPage } from './CaptainPage.tsx';
import { CaptainsPage } from './CaptainsPage.tsx';
import { ComplaintPage } from './ComplaintPage.tsx';
import { ComplaintsPage } from './ComplaintsPage.tsx';
import { ConversationsPage } from './ConversationsPage.tsx';
import { CustomerPage } from './CustomerPage.tsx';
import { CustomersPage } from './CustomersPage.tsx';
import { LogPage } from './LogPage.tsx';
import { LostItemPage } from './LostItemPage.tsx';
import { MoneyPage } from './MoneyPage.tsx';
import { NowPage } from './NowPage.tsx';
import { ObjectionPage } from './ObjectionPage.tsx';
import { PlacePage } from './PlacePage.tsx';
import { PlacesPage } from './PlacesPage.tsx';
import { PricesPage } from './PricesPage.tsx';
import { RidePage } from './RidePage.tsx';
import { RidesPage } from './RidesPage.tsx';
import { SettingsPage } from './SettingsPage.tsx';
import { SignalPage } from './SignalPage.tsx';
import { SignalsPage } from './SignalsPage.tsx';
import { TeamPage } from './TeamPage.tsx';
import type { TextId } from './texts.ts';

export type PageProps = {
  /** The server says that this person is not inside any more. */
  onEnded: () => void;
};
/** A page that shows more to some than to others. */
export type PersonalPageProps = PageProps & { person: StaffPerson };
export type OnePageProps = PersonalPageProps & {
  /** From the address: `/rides/<id>`, without what `under` says. */
  id: string;
  /** What stands above the page, as soon as it is known. */
  onTitle: (title: string) => void;
};
export type Page = {
  path: string;
  name: TextId;
  /** What stands above it, when the menu says it shorter. */
  title?: TextId;
  icon: IconName;
  /** Without it the server refuses what the page asks for, so the page is not in the menu. */
  permission: StaffPerson['permissions'][number];
  /** Another one that is enough for a part of the page. */
  or?: Page['permission'];
  Content: ComponentType<PersonalPageProps>;
  /** Below it: the page of one of its things, which has an address of its own. */
  Ones?: {
    under?: string;
    name: TextId;
    /** When not everybody who sees the page may see this. */
    permission?: Page['permission'];
    Content: ComponentType<OnePageProps>;
  }[];
};

/** In the order of the menu of the drawing. Each slice adds its own. */
const PAGES: Page[] = [
  {
    ...{ path: '/alarms', name: 'alarmsPage', icon: 'emergency', permission: 'followAlarms' },
    Content: AlarmsPage,
    Ones: [{ name: 'alarmsPage', Content: AlarmPage }],
  },
  {
    ...{ path: '/conversations', name: 'conversationsPage', icon: 'messages', permission: 'answerPeople' },
    Content: ConversationsPage,
  },
  {
    ...{ path: '/complaints', name: 'complaintsPage', icon: 'attention', permission: 'decideComplaints' },
    Content: ComplaintsPage,
    Ones: [
      { under: 'lost/', name: 'lostItem', Content: LostItemPage },
      { under: 'objection/', name: 'objection', Content: ObjectionPage },
      { name: 'complaint', Content: ComplaintPage },
    ],
  },
  {
    ...{ path: '/signals', name: 'signalsPage', icon: 'attention', permission: 'readSignals' },
    title: 'signalsToLookAt',
    Content: SignalsPage,
    Ones: [{ name: 'signalPage', Content: SignalPage }],
  },
  { path: '/now', name: 'nowPage', icon: 'whole-way', permission: 'readRides', Content: NowPage },
  {
    ...{ path: '/rides', name: 'ridesPage', icon: 'rides', permission: 'readRides', Content: RidesPage },
    Ones: [{ name: 'ridePage', Content: RidePage }],
  },
  {
    ...{ path: '/customers', name: 'customersPage', icon: 'account', permission: 'suspendCustomers' },
    Content: CustomersPage,
    Ones: [{ name: 'customerPage', Content: CustomerPage }],
  },
  {
    ...{ path: '/captains', name: 'captainsPage', icon: 'captain', permission: 'readCaptains' },
    Content: CaptainsPage,
    Ones: [
      {
        ...{ under: 'application/', name: 'applicationPage', permission: 'reviewCaptains' },
        Content: ApplicationPage,
      },
      { name: 'captainPage', Content: CaptainPage },
    ],
  },
  {
    ...{ path: '/money', name: 'money', icon: 'wallet', permission: 'readMoney', Content: MoneyPage },
    or: 'correctBalances',
    Ones: [{ name: 'agent', permission: 'readMoney', Content: AgentPage }],
  },
  { path: '/tariff', name: 'pricesPage', icon: 'price', permission: 'changePrices', Content: PricesPage },
  { path: '/borders', name: 'bordersPage', icon: 'zone', permission: 'changeAreas', Content: BordersPage },
  {
    ...{ path: '/places', name: 'placesPage', icon: 'place', permission: 'changePlaces' },
    Content: PlacesPage,
    Ones: [{ name: 'placePage', Content: PlacePage }],
  },
  { path: '/team', name: 'teamPage', icon: 'team', permission: 'changeTeam', Content: TeamPage },
  { path: '/log', name: 'log', icon: 'log', permission: 'readLog', Content: LogPage },
  {
    ...{ path: '/settings', name: 'settings', icon: 'settings', permission: 'changeSettings' },
    Content: SettingsPage,
  },
];

export const pagesOf = ({ permissions }: StaffPerson): Page[] =>
  PAGES.filter(({ permission, or }) => permissions.includes(permission) || (or && permissions.includes(or)));
