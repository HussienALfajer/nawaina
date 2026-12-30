import 'package:flutter/widgets.dart';

import 'bone.dart';
import 'choices.dart';
import 'generated/look.dart';
import 'l10n/texts.dart';
import 'look_icon.dart';
import 'pressable.dart';
import 'theme.dart';

/// The icon of a place on its colour. A type that a newer server sends gets the pin.
class PlaceTile extends StatelessWidget {
  const PlaceTile(this.type, {super.key});

  final String type;

  @override
  Widget build(BuildContext context) {
    final (icon, colour) = lookPlaces[type] ?? lookPlaces['unknown']!;
    return _Tile(
      colour: colour,
      child: LookIcon(icon, colour: coloursOf(context).onDark, size: LookSize.iconInTile),
    );
  }
}

class _Tile extends StatelessWidget {
  const _Tile({required this.colour, this.child});

  final Color colour;
  final Widget? child;

  @override
  Widget build(BuildContext context) => Container(
    width: LookSize.tile,
    height: LookSize.tile,
    alignment: Alignment.center,
    decoration: BoxDecoration(color: colour, borderRadius: const BorderRadius.all(LookCorner.tile)),
    child: child,
  );
}

/// One line of a [RowList]. All of it is pressed.
class ListRow extends StatelessWidget {
  const ListRow({
    required this.place,
    required this.title,
    required this.onPress,
    this.text,
    this.end,
    this.state,
    super.key,
  });

  final String place;
  final String title;

  /// Without it the title stands alone.
  final String? text;
  final String? end;

  /// How something about it stands, below the words. A square is what a good end is not, for whoever sees no colours.
  final ({String words, Color colour, bool isSquare})? state;
  final VoidCallback onPress;

  @override
  Widget build(BuildContext context) {
    final colours = coloursOf(context);
    final soft = LookType.small.copyWith(color: colours.soft);
    return Pressable(
      label: [title, text, state?.words, end].nonNulls.join(Texts.of(context).comma),
      onPress: onPress,
      child: _Line(
        tile: PlaceTile(place),
        title: Text(title, style: LookType.strong.copyWith(color: colours.ink)),
        text: state == null
            ? text == null
                  ? const SizedBox.shrink()
                  : Text(text!, style: soft)
            : Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  if (text case final text?) Text(text, style: soft),
                  _State(state!),
                ],
              ),
        end: end == null ? null : Text(end!, style: soft),
      ),
    );
  }
}

class _State extends StatelessWidget {
  const _State(this.state);
  final ({String words, Color colour, bool isSquare}) state;

  @override
  Widget build(BuildContext context) => Row(
    mainAxisSize: MainAxisSize.min,
    spacing: LookSpace.tight,
    children: [
      Container(
        width: 8,
        height: 8,
        decoration: BoxDecoration(
          shape: state.isSquare ? BoxShape.rectangle : BoxShape.circle,
          color: state.colour,
        ),
      ),
      Flexible(
        child: Text(state.words, style: LookType.label.copyWith(color: coloursOf(context).ink)),
      ),
    ],
  );
}

class _Line extends StatelessWidget {
  const _Line({required this.tile, required this.title, required this.text, this.end});

  final Widget tile;
  final Widget title;
  final Widget text;
  final Widget? end;

  @override
  Widget build(BuildContext context) => Container(
    constraints: const BoxConstraints(minHeight: LookSize.row),
    padding: const EdgeInsets.symmetric(vertical: LookSpace.tight),
    child: LayoutBuilder(
      builder: (context, space) {
        final words = WordsAndEnd(title: title, text: text, end: end);
        final beside = space.maxWidth - LookSize.tile - LookSpace.close;
        return beside < WordsAndEnd.leastWordsOf(context)
            ? Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                spacing: LookSpace.hair,
                children: [tile, words],
              )
            : Row(
                spacing: LookSpace.close,
                children: [
                  tile,
                  Expanded(child: words),
                ],
              );
      },
    ),
  );
}

/// The card that rows stand on.
class RowList extends StatelessWidget {
  const RowList({required this.children, super.key});

  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    final colours = coloursOf(context);
    return Container(
      padding: const EdgeInsets.symmetric(vertical: LookSpace.tight, horizontal: LookSpace.near),
      decoration: BoxDecoration(color: colours.card, borderRadius: const BorderRadius.all(LookCorner.card)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          for (final (at, row) in children.indexed)
            DecoratedBox(
              position: DecorationPosition.foreground,
              decoration: BoxDecoration(
                border: at == 0 ? null : Border(top: BorderSide(color: colours.line)),
              ),
              child: row,
            ),
        ],
      ),
    );
  }
}

/// As high as the rows that will come, which have an end or not.
class LoadingRows extends StatelessWidget {
  const LoadingRows({required this.count, required this.hasEnd, super.key});

  final int count;
  final bool hasEnd;

  @override
  Widget build(BuildContext context) => Bones(
    child: RowList(
      children: [
        for (var at = 0; at < count; at += 1)
          _Line(
            tile: _Tile(colour: coloursOf(context).bone),
            title: const Bone(style: LookType.strong, share: 0.62),
            text: const Bone(style: LookType.small, share: 0.34),
            end: hasEnd ? const BoneOfEnd(LookType.small) : null,
          ),
      ],
    ),
  );
}

/// In place of content that does not exist, or that could not be opened.
class Nothing extends StatelessWidget {
  const Nothing({required this.picture, required this.title, required this.text, this.button, super.key});

  /// Its icon, the tile of a place, or the outline of a seat.
  final Widget picture;
  final String title;

  /// What to do now.
  final String text;

  /// Where something can be done here.
  final Widget? button;

  /// The icon of what is missing.
  static Widget icon(BuildContext context, LookShape shape) =>
      LookIcon(shape, colour: coloursOf(context).ink, size: LookSize.iconOfNothing);

  @override
  Widget build(BuildContext context) {
    final colours = coloursOf(context);
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: LookSpace.edge, horizontal: LookSpace.close),
      child: Column(
        spacing: LookSpace.near,
        children: [
          picture,
          Semantics(
            liveRegion: true,
            child: MergeSemantics(
              child: Column(
                children: [
                  Text(
                    title,
                    textAlign: TextAlign.center,
                    style: LookType.strong.copyWith(color: colours.ink),
                  ),
                  Text(
                    text,
                    textAlign: TextAlign.center,
                    style: LookType.small.copyWith(color: colours.soft),
                  ),
                ],
              ),
            ),
          ),
          ?button,
        ],
      ),
    );
  }
}
