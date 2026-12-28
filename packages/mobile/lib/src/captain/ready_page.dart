import 'dart:async';

import 'package:material_ui/material_ui.dart';

import '../arrive.dart';
import '../button.dart';
import '../customer/pieces.dart';
import '../customer/turning.dart';
import '../generated/look.dart';
import '../l10n/texts.dart';
import '../look_icon.dart';
import '../notice.dart';
import '../theme.dart';
import 'session.dart';

/// What the phone has to allow, once before the first work and later from the account and from the help.
class ReadyPage extends StatefulWidget {
  const ReadyPage({
    required this.session,
    required this.after,
    required this.onReady,
    required this.onBack,
    super.key,
  });

  final CaptainSession session;
  final Duration after;

  /// The first time. Later the page has a way back instead.
  final VoidCallback? onReady;
  final VoidCallback? onBack;

  @override
  State<ReadyPage> createState() => _ReadyPageState();
}

class _ReadyPageState extends State<ReadyPage> {
  bool _isTrying = false;

  /// The captain hears how an order sounds, for as long as it takes to know it.
  void _try() {
    setState(() => _isTrying = true);
    unawaited(widget.session.tryRing());
  }

  @override
  void dispose() {
    if (_isTrying) unawaited(widget.session.phone.quiet());
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final session = widget.session;
    final (:location, :notifications, :battery) = session.allowed;
    final isFirst = widget.onReady != null;
    final missing = !session.canWork && !notifications
        ? texts.allowBothFirst
        : !session.canWork
        ? texts.allowLocationFirst
        : !notifications
        ? texts.allowNotificationsFirst
        : null;
    Widget row(LookShape icon, String title, String text, String what, {required bool isOn}) => LineRow(
      icon: icon,
      title: title,
      text: text,
      isGood: isOn,
      isOn: isOn,
      end: isOn
          ? Pops(child: LookIcon(LookIcons.check, colour: coloursOf(context).good, line: 2.5))
          : const _Allow(),
      onPress: isOn ? () {} : () => unawaited(session.allow(what)),
    );
    return Arriving(
      after: widget.after > Duration.zero ? widget.after : waitOf(context),
      builder: (context, one) => PaperPage(
        top: isFirst ? null : PageTop(title: texts.isPhoneReady, onBack: widget.onBack!),
        foot: [if (isFirst) Button(text: texts.phoneReady, missing: missing, onPress: widget.onReady!)],
        children: [
          if (isFirst) one(PageTitle(texts.prepareTitle)),
          one(Say(isFirst ? texts.prepareWhy : texts.isPhoneReadyWhy)),
          one(
            Group(
              children: [
                row(
                  LookIcons.place,
                  texts.allowLocation,
                  location == 'using' ? texts.allowAlwaysHow : texts.allowLocationWhy,
                  'location',
                  isOn: location == 'always',
                ),
                row(
                  LookIcons.bell,
                  texts.allowNotifications,
                  texts.allowNotificationsWhy,
                  'notifications',
                  isOn: notifications,
                ),
                row(LookIcons.battery, texts.allowBattery, texts.allowBatteryWhy, 'battery', isOn: battery),
              ],
            ),
          ),
          if (missing == null && location != 'always')
            LineComes(
              child: Notice(kind: NoticeKind.warning, text: texts.mayNotFind),
            )
          else if (missing == null && !battery)
            LineComes(
              child: Notice(kind: NoticeKind.information, text: texts.batteryLater),
            ),
          if (!isFirst && notifications)
            one(Button(text: texts.tryRing, kind: ButtonKind.secondary, onPress: _try)),
          if (_isTrying)
            LineComes(
              child: Notice(kind: NoticeKind.success, text: texts.ringTried),
            ),
        ],
      ),
    );
  }
}

class _Allow extends StatelessWidget {
  const _Allow();

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 7),
    decoration: BoxDecoration(
      color: coloursOf(context).ink,
      borderRadius: const BorderRadius.all(LookCorner.full),
    ),
    child: Text(Texts.of(context).allow, style: LookType.label.copyWith(color: coloursOf(context).card)),
  );
}
