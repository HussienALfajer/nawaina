import 'dart:async';

import 'package:material_ui/material_ui.dart';

import '../arrive.dart';
import '../button.dart';
import '../field.dart';
import '../generated/look.dart';
import '../l10n/texts.dart';
import '../notice.dart';
import '../rows.dart';
import '../sign_in/about_page.dart' show keepWithin, writtenWords;
import '../theme.dart';
import 'city_map.dart';
import 'home_page.dart';
import 'location.dart';
import 'map_scene.dart';
import 'pieces.dart';
import 'places.dart';
import 'search_page.dart' show viewAround;
import 'session.dart';
import 'turning.dart';

enum PinFor { destination, meeting, home, work, other }

/// The map moves below the pin until it stands where the customer means.
class PinPage extends StatefulWidget {
  const PinPage({
    required this.session,
    required this.what,
    required this.onChosen,
    required this.onBack,
    this.start,
    this.isBusy = false,
    this.failure,
    super.key,
  });

  final CustomerSession session;
  final PinFor what;

  /// Where the pin stands first.
  final Spot? start;
  final bool isBusy;
  final String? failure;

  /// The place, and for a further place of the customer the name that they gave it.
  final void Function(Place place, String name) onChosen;
  final VoidCallback onBack;

  @override
  State<PinPage> createState() => _PinPageState();
}

class _PinPageState extends State<PinPage> {
  final _name = TextEditingController();

  /// As long as the server takes it.
  static const _most = 40;
  late List<Spot> _view = viewAround(widget.session, widget.start);

  /// The pin stands where the customer is now, or where they meant before.
  late bool _isKnown = widget.start != null || _view.length == 1 && !widget.session.isPlaceOld;

  /// Where the finger left the map.
  Spot? _moved;

  Spot? get _spot => _moved ?? (_view.length == 1 ? _view.single : _middle);

  Spot? get _middle => _view.isEmpty
      ? null
      : (
          longitude: _view.map((spot) => spot.longitude).reduce((a, b) => a + b) / _view.length,
          latitude: _view.map((spot) => spot.latitude).reduce((a, b) => a + b) / _view.length,
        );

  @override
  void initState() {
    super.initState();
    keepWithin(_name, _most);
    if (_view case [final only]) unawaited(widget.session.findStreet(only));
  }

  @override
  void didUpdateWidget(PinPage old) {
    super.didUpdateWidget(old);
    // The phone knows only now where it is. Nobody's own choice is moved away.
    final here = widget.session.here;
    if (_moved == null && widget.start == null && here != null) {
      if (_view.length != 1 || _view.single != here) {
        _view = [here];
        unawaited(widget.session.findStreet(here));
      }
      _isKnown = _isKnown || !widget.session.isPlaceOld;
    }
  }

  @override
  void dispose() {
    _name.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final session = widget.session;
    final spot = _spot;
    final place = spot == null ? null : session.nameOf(spot, texts.nearPlace);
    final here = session.here;
    final (title, button) = switch (widget.what) {
      PinFor.destination => (texts.movePin, texts.myDestination),
      PinFor.meeting => (texts.meetWhere, texts.meetHere),
      PinFor.home => (texts.whereIsHome, texts.here),
      PinFor.work => (texts.whereIsWork, texts.here),
      PinFor.other => (texts.whereIsPlace, texts.here),
    };
    final far = here == null || spot == null ? null : metresBetween(here, spot);
    return Arriving(
      after: waitOf(context),
      builder: (context, one) => MapPage(
        least: 220,
        map: CityMap(
          MapScene(
            view: _view,
            me: here,
            names: namesAround(session, spot, 40),
            onMoved: (spot) {
              setState(() => _moved = spot);
              unawaited(session.findStreet(spot));
            },
          ),
          hasPin: true,
          creditAbove: 29,
        ),
        onBack: widget.onBack,
        children: [
          one(PageTitle(title)),
          if (widget.what == PinFor.meeting && session.whereabouts is! Here && session.whereabouts != null)
            one(LocationNotice(session.whereabouts!, canMoveMap: true)),
          if (place != null)
            one(
              Semantics(
                liveRegion: true,
                child: MergeSemantics(
                  child: PaperCard(
                    child: Row(
                      spacing: LookSpace.close,
                      children: [
                        PlaceTile(place.type),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                placeText(texts, place),
                                style: LookType.strong.copyWith(color: coloursOf(context).ink),
                              ),
                              if (far != null && far > 30)
                                Text(
                                  texts.awayFromYou(farText(texts, far)),
                                  style: LookType.small.copyWith(color: coloursOf(context).soft),
                                ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
          if (widget.what == PinFor.other)
            one(
              ListenableBuilder(
                listenable: _name,
                builder: (context, _) => Field(
                  label: texts.placeName,
                  controller: _name,
                  example: texts.placeNameExample,
                  isName: true,
                ),
              ),
            ),
          if (widget.failure case final failure?)
            LineComes(
              child: Notice(kind: NoticeKind.error, text: failure),
            ),
          one(
            ListenableBuilder(
              listenable: _name,
              builder: (context, _) => Button(
                text: button,
                busy: widget.isBusy,
                // The middle of the city is nobody's door, and neither is where they were an hour ago.
                missing: spot == null || _moved == null && !_isKnown
                    ? texts.movePin
                    : widget.what == PinFor.other && writtenWords(_name.text, _most).isEmpty
                    ? texts.placeNameFirst
                    : null,
                onPress: () => widget.onChosen(place!, writtenWords(_name.text, _most)),
              ),
            ),
          ),
        ],
      ),
    );
  }
}
