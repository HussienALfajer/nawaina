import type { StaffPerson } from '@nawaina/api-client';
import type { IconName } from '@nawaina/web';
import type { ComponentType } from 'react';
import { BordersPage } from './BordersPage.tsx';
import { LogPage } from './LogPage.tsx';
import { PlacesPage } from './PlacesPage.tsx';
import { PricesPage } from './PricesPage.tsx';
import { RidePage } from './RidePage.tsx';
import { RidesPage } from './RidesPage.tsx';
import { SettingsPage } from './SettingsPage.tsx';
import type { TextId } from './texts.ts';

export type PageProps = {
  /** The server says that this person is not inside any more. */
  onEnded: () => void;
};
export type OnePageProps = PageProps & {
  /** From the address: `/rides/<id>`. */
  id: string;
  /** What stands above the page, as soon as it is known. */
  onTitle: (title: string) => void;
};
export type Page = {
  path: string;
  name: TextId;
  icon: IconName;
  /** Without it the server refuses what the page asks for, so the page is not in the menu. */
  permission: StaffPerson['permissions'][number];
  Content: ComponentType<PageProps>;
  /** Below it: the page of one of its things, which has an address of its own. */
  One?: { name: TextId; Content: ComponentType<OnePageProps> };
};

/** In the order of the menu of the drawing. Each slice adds its own. */
const PAGES: Page[] = [
  {
    ...{ path: '/rides', name: 'ridesPage', icon: 'rides', permission: 'readRides', Content: RidesPage },
    One: { name: 'ridePage', Content: RidePage },
  },
  { path: '/tariff', name: 'pricesPage', icon: 'price', permission: 'changePrices', Content: PricesPage },
  { path: '/borders', name: 'bordersPage', icon: 'zone', permission: 'changeAreas', Content: BordersPage },
  { path: '/places', name: 'placesPage', icon: 'place', permission: 'changePlaces', Content: PlacesPage },
  { path: '/log', name: 'log', icon: 'log', permission: 'readLog', Content: LogPage },
  {
    ...{ path: '/settings', name: 'settings', icon: 'settings', permission: 'changeSettings' },
    Content: SettingsPage,
  },
];

export const pagesOf = ({ permissions }: StaffPerson): Page[] =>
  PAGES.filter(({ permission }) => permissions.includes(permission));
