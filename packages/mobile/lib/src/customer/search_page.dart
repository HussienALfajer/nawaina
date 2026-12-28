import 'package:material_ui/material_ui.dart';

import '../arrive.dart';
import '../generated/look.dart';
import '../l10n/texts.dart';
import '../look_icon.dart';
import '../notice.dart';
import '../press_motion.dart';
import '../pressable.dart';
import '../rows.dart';
import '../theme.dart';
import 'home_page.dart';
import 'map_scene.dart';
import 'pieces.dart';
import 'places.dart';
import 'session.dart';
import 'turning.dart';

/// Finds a place among those on the phone, by its name or by its kind.
class SearchPage extends StatefulWidget {
  const SearchPage({
    required this.session,
    required this.from,
    required this.onFrom,
    required this.onPin,
    required this.onGo,
    required this.onBack,
    super.key,
  });

  final CustomerSession session;

  /// Where the captain meets the customer. Null when nobody knows it yet.
  final Place? from;
  final VoidCallback onFrom;
  final VoidCallback onPin;
  final ValueChanged<Place> onGo;
  final VoidCallback onBack;

  @override
  State<SearchPage> createState() => _SearchPageState();
}

class _SearchPageState extends State<SearchPage> {
  final _typed = TextEditingController();
  String? _kind;

  static const _most = 7;

  @override
  void initState() {
    super.initState();
    _typed.addListener(() => setState(() {}));
  }

  @override
  void dispose() {
    _typed.dispose();
    super.dispose();
  }

  static Set<String> _typesOf(String kind) => switch (kind) {
    'landmark' => const {'landmark', 'public_office'},
    'school' => const {'school', 'university'},
    _ => {kind},
  };

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final session = widget.session;
    final near = widget.from?.spot ?? session.here;
    final found = session.places.find(
      _typed.text,
      from: near,
      types: _kind == null ? null : _typesOf(_kind!),
    );
    final isFirst = plainWord(_typed.text).isEmpty && _kind == null;
    final kinds = [
      ('hospital', texts.kindHospitals, LookIcons.hospital),
      ('market', texts.kindMarkets, LookIcons.market),
      ('mosque', texts.kindMosques, LookIcons.mosque),
      ('landmark', texts.kindLandmarks, LookIcons.landmark),
      ('school', texts.kindSchools, LookIcons.school),
    ].where((kind) => session.places.all.any((place) => _typesOf(kind.$1).contains(place.type))).toList();
    return Column(
      children: [
        PageTop(title: texts.whereToShort, onBack: widget.onBack),
        Expanded(
          child: Arriving(
            after: waitOf(context),
            builder: (context, one) => ListView(
              keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
              padding: EdgeInsets.fromLTRB(16, 4, 16, 22 + MediaQuery.paddingOf(context).bottom),
              children: [
                Travels(
                  name: 'find',
                  child: JourneyFrame(hasEdge: true, from: _from(texts), to: _to(texts)),
                ),
                const SizedBox(height: 10),
                if (kinds.isNotEmpty)
                  one(
                    // Only kinds that lead somewhere. Those that do not fit are beside it.
                    SingleChildScrollView(
                      scrollDirection: Axis.horizontal,
                      clipBehavior: Clip.none,
                      child: Row(
                        spacing: LookSpace.tight,
                        children: [
                          for (final (kind, word, icon) in kinds)
                            Pill(
                              text: word,
                              icon: icon,
                              isChosen: _kind == kind,
                              onPress: () => setState(() => _kind = _kind == kind ? null : kind),
                            ),
                        ],
                      ),
                    ),
                  ),
                const SizedBox(height: 14),
                if (session.kept.home?.ordersPaused case final paused?) ...[
                  one(PausedNotice(paused)),
                  const SizedBox(height: 14),
                ],
                if (session.isOffline && session.places.all.isNotEmpty) ...[
                  one(Notice(kind: NoticeKind.offline, text: texts.searchesHere)),
                  const SizedBox(height: 14),
                ],
                if (found.isNotEmpty) ...[
                  Semantics(
                    liveRegion: true,
                    child: one(
                      SmallTitle(
                        isFirst
                            ? (near == null ? texts.cityPlaces : texts.nearestToYou)
                            : texts.placesFound(found.length),
                      ),
                    ),
                  ),
                  const SizedBox(height: LookSpace.tight),
                  one(
                    RowList(
                      children: [
                        for (final place in found.take(_most))
                          _Comes(
                            key: ValueKey(place.id),
                            child: ListRow(
                              place: place.type,
                              title: place.name,
                              text: near == null
                                  ? null
                                  : farText(texts, metresBetween(near, Place.landmark(place).spot)),
                              onPress: () => widget.onGo(Place.landmark(place)),
                            ),
                          ),
                      ],
                    ),
                  ),
                ] else if (session.places.all.isEmpty)
                  one(
                    session.isOffline
                        ? Nothing(
                            picture: Nothing.icon(context, LookIcons.download),
                            title: texts.noPlacesYet,
                            text: texts.noPlacesYetWhat,
                          )
                        : const LoadingRows(count: 5, hasEnd: false),
                  )
                else
                  one(
                    Nothing(
                      picture: Nothing.icon(context, LookIcons.search),
                      title: texts.notFound(_typed.text.trim().isEmpty ? _wordOf(kinds) : _typed.text.trim()),
                      text: texts.notFoundWhat,
                    ),
                  ),
                const SizedBox(height: 14),
                one(
                  LineRow(
                    icon: LookIcons.place,
                    isYellow: true,
                    isAlone: true,
                    title: texts.setOnMap,
                    text: texts.setOnMapWhy,
                    onPress: widget.onPin,
                  ),
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }

  String _wordOf(List<(String, String, LookShape)> kinds) =>
      kinds.where((kind) => kind.$1 == _kind).firstOrNull?.$2 ?? '';

  Widget _from(Texts texts) {
    final colours = coloursOf(context);
    final from = widget.from;
    final words = from == null ? texts.setYourPlace : (from.name ?? texts.yourPlace);
    return Pressable(
      label: texts.changeThis(texts.from, words),
      onPress: widget.onFrom,
      isWide: true,
      child: ConstrainedBox(
        constraints: const BoxConstraints(minHeight: 50),
        child: Row(
          spacing: 6,
          children: [
            if (!hasLargeText(context))
              SizedBox(
                width: 34,
                child: Text(texts.from, style: LookType.small.copyWith(color: colours.soft)),
              ),
            Expanded(
              child: Text(
                words,
                style: LookType.label.copyWith(color: colours.ink, fontWeight: FontWeight.w700),
              ),
            ),
            Text(
              texts.change,
              style: LookType.small.copyWith(
                color: colours.link,
                decoration: TextDecoration.underline,
                decorationColor: colours.link,
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _to(Texts texts) {
    final colours = coloursOf(context);
    return ConstrainedBox(
      constraints: const BoxConstraints(minHeight: 50),
      child: Row(
        spacing: 6,
        children: [
          if (!hasLargeText(context))
            ExcludeSemantics(
              child: SizedBox(
                width: 34,
                child: Text(texts.to, style: LookType.small.copyWith(color: colours.soft)),
              ),
            ),
          Expanded(
            child: MergeSemantics(
              child: Semantics(
                label: texts.whereToShort,
                child: TextField(
                  controller: _typed,
                  autofocus: true,
                  textInputAction: TextInputAction.search,
                  style: LookType.text.copyWith(color: colours.ink),
                  cursorColor: colours.ink,
                  decoration: InputDecoration(
                    isCollapsed: true,
                    border: InputBorder.none,
                    contentPadding: const EdgeInsets.symmetric(vertical: LookSpace.close),
                    hintText: texts.findExample,
                    hintStyle: LookType.text.copyWith(color: colours.soft),
                    hintMaxLines: 3,
                  ),
                ),
              ),
            ),
          ),
          if (_typed.text.isEmpty)
            SizedBox.square(
              dimension: LookSize.touch,
              child: Center(child: LookIcon(LookIcons.search, colour: colours.ink)),
            )
          else
            IconPress(
              label: texts.clear,
              onPress: _typed.clear,
              child: LookIcon(LookIcons.close, colour: colours.ink),
            ),
        ],
      ),
    );
  }
}

/// A place that was not in the list before comes in from a little below.
class _Comes extends StatelessWidget {
  const _Comes({required this.child, super.key});
  final Widget child;

  @override
  Widget build(BuildContext context) => TweenAnimationBuilder(
    tween: Tween(begin: 0.0, end: 1.0),
    duration: MediaQuery.disableAnimationsOf(context) ? Duration.zero : LookMotion.lineComes,
    curve: comes,
    builder: (context, come, child) => Opacity(
      opacity: come,
      child: Transform.translate(offset: Offset(0, 14 * (1 - come)), child: child),
    ),
    child: child,
  );
}

/// Where a map begins when it asks for a point: at the customer, or in the middle of the city.
List<Spot> viewAround(CustomerSession session, Spot? spot) => spot != null
    ? [spot]
    : session.here != null
    ? [session.here!]
    : [for (final place in session.places.all.take(8)) Place.landmark(place).spot];
