import { Logo, PassengerMark, Text } from '@nawaina/web';

const house = (x: number, width: number, height: number) => `M${x} 200v-${height}h${width}v${height}z`;
const tree = (x: number, height: number) =>
  `M${x} 200q-13-${height / 2} 0-${height}q13 ${height / 2} 0 ${height}z`;
/** The same city as in the apps: the castle and the mosque behind, houses and trees in front. */
const FAR = [
  'M40 200L110 118H330L400 200z',
  'M118 120V96h12v8h12v-8h12v8h12v-8h12v8h20V70h44v34h20v-8h12v8h12v-8h12v8h12v-8h12v24z',
  house(470, 60, 64),
  house(540, 44, 92),
  'M640 200V96h30v104zM636 96h38l-19-26z',
  'M684 200v-52a44 44 0 0 1 88 0v52z',
  'M726 106v-14h4v14z',
].join('');
const NEAR = [
  ...[house(10, 54, 44), house(70, 38, 66), tree(135, 74), tree(160, 56), house(200, 70, 38)],
  ...[house(276, 36, 58), tree(345, 82), house(390, 58, 50), tree(478, 64), tree(500, 84)],
  ...[house(540, 80, 40), house(626, 42, 62), tree(700, 70), house(735, 50, 46)],
].join('');

const Row = ({ path, name }: { path: string; name: string }) => (
  <svg className={name} viewBox="0 0 1600 200" preserveAspectRatio="xMaxYMax slice" aria-hidden="true">
    <path d={path} />
    <path d={path} transform="translate(800)" />
  </svg>
);

/** The yellow city over the sign-in, with the passenger on the road. */
export const City = () => (
  <div className="city on-brand">
    <div className="city-name">
      <Logo />
      <b>
        <Text id="agent" />
      </b>
    </div>
    <span className="sun" />
    <Row path={FAR} name="far" />
    <Row path={NEAR} name="near" />
    <div className="city-road">
      <i />
    </div>
    <span className="city-passenger">
      <PassengerMark />
    </span>
  </div>
);
