import 'package:material_ui/material_ui.dart';
import 'package:nawaina_api_client/nawaina_api_client.dart' 
    show HomeOrdersPaused, Landmark, PublishedPrice, SavedPlace;

import '../amount.dart';
import '../api.dart' show Got;
import '../arrive.dart';
import '../cases/on_home.dart';
import '../penalties/on_home.dart';
import '../generated/look.dart';
import '../l10n/texts.dart';
import '../look_icon.dart';
import '../notice.dart';
import '../pressable.dart';
import '../rows.dart';
import '../safety/help.dart';
import '../syrian_time.dart';
import '../theme.dart';
import 'city_map.dart';
import 'doors.dart';
import 'location.dart';
import 'map_scene.dart';
import 'pieces.dart';
import 'places.dart';
import 'ride.dart';
import 'session.dart';
import 'turning.dart';

/// Of a customer who wrote no other kind down.
SavedPlace? savedPlace(CustomerSession session, String kind) =>
    session.kept.about?.places.where((place) => place.kind.toJson() == kind).firstOrNull;

/// Why nobody can order now, on every page that would lead to an order.
class PausedNotice extends StatelessWidget {
  const PausedNotice(this.paused, {this.hasRide = false, super.key});
  final HomeOrdersPaused paused;

  /// Then the customer hears that it goes on.
  final bool hasRide;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final reason = paused.reason.toJson();
    return Notice(
      kind: NoticeKind.warning,
      text: hasRide ? texts.stoppedButRide(reason) : texts.stopped(reason),
    );
  }
}

/// Says why the phone does not know where it is, and leads to its settings.
class LocationNotice extends StatelessWidget {
  const LocationNotice(this.whereabouts, {this.canMoveMap = false, super.key});
  final Whereabouts whereabouts;
  final bool canMoveMap;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    return Notice(
      kind: NoticeKind.warning,
      text: canMoveMap
          ? texts.noLocationMeet
          : whereabouts is LocationRefused
          ? texts.locationRefused
          : texts.noLocation,
      action: (text: texts.turnOnLocation, onPress: PhoneLocation.openSettings),
    );
  }
}

/// Where to? The places of before first, so that two actions order a car (AC-1 of S-013).
class HomePage extends StatefulWidget {
  const HomePage({
    required this.session,
    required this.name,
    required this.after,
    required this.hasBanner,
    required this.onFind,
    required this.onPin,
    required this.onSaved,
    required this.onGo,
    required this.onAccount,
    required this.onCase,
    required this.onPenalty,
    required this.onPenalties,
    required this.onHelp,
    super.key,
  });

  final CustomerSession session;
  final String name;
  final Duration after;
  final bool hasBanner;
  final VoidCallback onFind;
  final VoidCallback onPin;

  /// «home» or «work», which may not be set yet.
  final ValueChanged<String> onSaved;
  final ValueChanged<Place> onGo;
  final VoidCallback onAccount;

  /// To a complaint that waits for this person, or that was decided.
  final ValueChanged<String> onCase;

  /// To one of the amounts that are owed, and to all of them.
  final ValueChanged<String> onPenalty;
  final VoidCallback onPenalties;
  final VoidCallback onHelp;

  @override
  State<HomePage> createState() => _HomePageState();
}

class _HomePageState extends State<HomePage> {
  /// When each price was asked for last.
  final _asked = <Spot, DateTime>{};
  static const _asksAgainAfter = Duration(minutes: 1);

  /// Where the customer went before, the last one first, and when.
  static List<({Place place, DateTime at, Landmark? doors})> _before(CustomerSession session) {
    final places = <({Place place, DateTime at, Landmark? doors})>[];
    final isInAleppo = session.isInAleppo(session.pickup);
    for (final ride in session.rides) {
      if (ride.state.toJson() != 'completed') continue;
      final went = Place.fromJson(ride.to.toJson());
      final known = session.places.knownAt(went.spot)?.place;
      final doors = known == null || doorsOf(known).isEmpty ? null : known;
      // Another time it may be another door.
      final to = doors == null ? went : Place.landmark(doors);
      // Nobody is driven from one place in Aleppo to another.
      if (isInAleppo && session.isInAleppo(to.spot)) continue;
      if (to.name == null || places.any((one) => one.place.name == to.name || one.place.isAt(to))) continue;
      final type = session.places.near(to.spot);
      places.add((
        place: Place(
          to.spot,
          to.name,
          type: type?.place.type ?? 'unknown',
          landmarkId: to.landmarkId,
          doorId: to.doorId,
        ),
        at: ride.createdAt,
        doors: doors,
      ));
      if (places.length == 3) break;
    }
    return places;
  }

  /// Not the door that somebody stands at.
  static List<Landmark> _nearest(CustomerSession session) => session.places
      .find('', from: session.here)
      .where(
        (place) => session.here == null || metresBetween(session.here!, Place.landmark(place).spot) > 100,
      )
      .take(3)
      .toList();

  void _askPrices(List<Place> places) {
    final session = widget.session;
    final here = session.pickup;
    if (here == null || session.isOffline || session.kept.home?.ordersPaused != null) return;
    final from = session.nameOf(here, Texts.of(context).nearPlace);
    for (final place in places) {
      // It ran out, or a ride used it up.
      if (session.offerFor(from, place, CarType.taxi) != null) continue;
      final last = _asked[place.spot];
      if (last != null && session.now.difference(last) < _asksAgainAfter) continue;
      _asked[place.spot] = session.now;
      session.offer(from, place, CarType.taxi).then((answer) {
        if (mounted && answer is Got) setState(() {});
      }).ignore();
    }
  }

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final colours = coloursOf(context);
    final session = widget.session;
    final here = session.here;
    final home = session.kept.home;
    final before = _before(session);
    final nearest = before.isEmpty ? _nearest(session) : const <Landmark>[];
    final rows = [for (final one in before) one.place, for (final one in nearest) Place.landmark(one)];
    _askPrices(rows);
    String? price(Place to) {
      final from = session.pickup;
      if (from == null) return null;
      final offer = session.offerFor(session.nameOf(from, texts.nearPlace), to, CarType.taxi);
      return offer == null ? null : amount(offer.price);
    }

    final road = session.road;
    // The first point of the table, so that everybody sees that we drive there, and for how much.
    final point = road == null || session.isInAleppo(session.pickup)
        ? null
        : road.points.where((point) => !rows.any((row) => row.name == point.name)).firstOrNull;

    final view = here == null
        ? [for (final place in session.places.all.take(8)) Place.landmark(place).spot]
        : [here];
    final penalties = penaltiesOnHome(context, session, onOne: widget.onPenalty, onAll: widget.onPenalties);
    final hasNotice =
        penalties.isNotEmpty ||
        session.cases.asked.isNotEmpty ||
        session.cases.closed.isNotEmpty ||
        home?.ordersPaused != null ||
        session.isGivingUp && session.isOffline ||
        session.whereabouts != null && session.whereabouts is! Here;
    final isLate = home?.pricesRiseAt?.isAfter(session.now) ?? false;
    return Arriving(
      after: widget.after > Duration.zero ? widget.after : waitOf(context),
      builder: (context, one) => MapPage(
        // What has to be read must not push the search below the bar.
        share: !isLowScreen(context)
            ? .37
            : hasNotice
            ? .19
            : .32,
        isTab: true,
        hasBanner: widget.hasBanner,
        map: CityMap(MapScene(view: view, me: here, names: _names(session, here)), creditAbove: 29),
        onMap: [
          PositionedDirectional(
            top: 14 + MediaQuery.paddingOf(context).top,
            end: 16,
            child: HelpButton(session, onPress: widget.onHelp),
          ),
          PositionedDirectional(
            top: 14 + MediaQuery.paddingOf(context).top,
            start: 16,
            child: Pressable(
              label: texts.myAccount,
              onPress: widget.onAccount,
              corners: const BorderRadius.all(LookCorner.full),
              child: Container(
                padding: const EdgeInsets.all(3),
                decoration: BoxDecoration(color: colours.card, shape: BoxShape.circle),
                child: Face(name: widget.name, photo: session.kept.photo),
              ),
            ),
          ),
        ],
        children: [
          one(PageTitle(texts.whereTo(widget.name))),
          ...casesOnHome(context, session, onCase: widget.onCase),
          ...penalties,
          if (home?.ordersPaused case final paused?) one(PausedNotice(paused, hasRide: widget.hasBanner)),
          if (session.isGivingUp && session.isOffline)
            one(Notice(kind: NoticeKind.offline, text: texts.givingUpOffline)),
          if (home?.announcement case final news? when news.until.isAfter(session.now))
            one(Notice(kind: NoticeKind.information, text: news.text)),
          if (isLate)
            one(
              Notice(
                kind: NoticeKind.information,
                text: texts.pricesRise(
                  syrianDay(texts, home!.pricesRiseAt!, session.now),
                  syrianTime(home.pricesRiseAt!),
                ),
              ),
            ),
          if (session.whereabouts case final nowhere? when nowhere is! Here) one(LocationNotice(nowhere)),
          one(
            Travels(
              name: 'find',
              child: Pressable(
                label: texts.findPlace,
                onPress: widget.onFind,
                isWide: true,
                corners: const BorderRadius.all(LookCorner.field),
                child: Container(
                  constraints: const BoxConstraints(minHeight: LookSize.field),
                  padding: const EdgeInsets.symmetric(horizontal: LookSpace.near, vertical: LookSpace.tight),
                  decoration: BoxDecoration(
                    color: colours.card,
                    borderRadius: const BorderRadius.all(LookCorner.field),
                    border: Border.all(color: colours.edge, width: 1.5),
                  ),
                  child: Row(
                    spacing: LookSpace.tight,
                    children: [
                      LookIcon(LookIcons.search, colour: colours.ink),
                      Expanded(
                        child: Text(texts.findPlace, style: LookType.text.copyWith(color: colours.soft)),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
          one(
            Wrap(
              spacing: LookSpace.tight,
              runSpacing: LookSpace.tight,
              children: [
                Pill(
                  text: texts.homePlace,
                  icon: LookIcons.home,
                  isTight: true,
                  onPress: () => widget.onSaved('home'),
                ),
                Pill(
                  text: texts.workPlace,
                  icon: LookIcons.publicOffice,
                  isTight: true,
                  onPress: () => widget.onSaved('work'),
                ),
                Pill(text: texts.onTheMap, icon: LookIcons.place, isTight: true, onPress: widget.onPin),
              ],
            ),
          ),
          if (nearest.isNotEmpty) one(SmallTitle(here == null ? texts.cityPlaces : texts.nearestToYou)),
          if (rows.isNotEmpty || point != null)
            one(
              RowList(
                children: [
                  for (final (index, place) in rows.indexed)
                    ListRow(
                      place: place.type,
                      title: place.name!,
                      text: index < before.length
                          ? [
                              if (before[index].doors case final doors?) doorWords(texts, doors),
                              texts.wentThere(syrianDay(texts, before[index].at, session.now)),
                            ].join(texts.comma)
                          : whatOf(texts, nearest[index - before.length], from: here),
                      end: price(place),
                      onPress: () => widget.onGo(place),
                    ),
                  if (point != null)
                    ListRow(
                      place: session.places.byId(point.landmarkId)?.type ?? 'unknown',
                      title: point.name,
                      text: texts.farWholeCar(shortFar(texts, point.metres)),
                      end: amount(point.taxi),
                      onPress: () => widget.onGo(placeOfPoint(session, point)),
                    ),
                ],
              ),
            ),
        ],
      ),
    );
  }

  static List<NamedSpot> _names(CustomerSession session, Spot? here) => namesAround(session, here, 24);
}

/// Below the name of a place: how many doors it has, and how far away it is.
String? whatOf(Texts texts, Landmark place, {Spot? from}) {
  final words = [
    if (doorsOf(place).isNotEmpty) doorWords(texts, place),
    if (from != null) farText(texts, metresBetween(from, Place.landmark(place).spot)),
  ];
  return words.isEmpty ? null : words.join(texts.comma);
}

/// A point of the table, as somewhere to go.
Place placeOfPoint(CustomerSession session, PublishedPrice point) => Place(
  (longitude: point.longitude.toDouble(), latitude: point.latitude.toDouble()),
  point.name,
  type: session.places.byId(point.landmarkId)?.type ?? 'unknown',
  landmarkId: point.landmarkId,
);

/// The nearest names, as many as a phone can draw without waiting.
List<NamedSpot> namesAround(CustomerSession session, Spot? middle, int count) =>
    session.places.namesNear(middle, count: count);
