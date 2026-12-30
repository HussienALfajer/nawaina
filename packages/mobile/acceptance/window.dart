// Both apps in a window of the computer, for whoever tries a page without a phone (`pnpm window`). They are the apps
// themselves in the invented Nawaina of the tests. Beside the phone stand buttons for what somebody else would do: a
// captain who accepts, the office that answers, a lost connection. The map is drawn, and nothing rings or is dialled.
// ignore_for_file: invalid_use_of_visible_for_testing_member
import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter/gestures.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:http/http.dart' as http;
import 'package:nawaina_mobile/nawaina_mobile.dart';
import 'package:nawaina_mobile/src/captain/joining/paper_phone.dart';
import 'package:nawaina_mobile/src/generated/look.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'corrections_world.dart';
import 'customer_world.dart' as customers;
import 'drawn_map.dart';
import 'joining_world.dart' show JoiningWorld, PapersPhone;

Future<void> main() async {
  final computer = _Computer();
  debugDefaultTargetPlatformOverride = TargetPlatform.android;
  WidgetsApp.debugAllowBannerOverride = false;
  mapEngine = (context, scene) => DrawnMap(scene);
  paperPhone = PapersPhone();
  runApp(_Desk(computer.phone));
}

/// Takes the mouse for a finger, so that it drags a page as one does, and answers for the phone.
class _Computer extends WidgetsFlutterBinding {
  late final _Phone phone;

  @override
  BinaryMessenger createBinaryMessenger() => phone = _Phone(super.createBinaryMessenger());

  @override
  void handlePointerEvent(PointerEvent event) => super.handlePointerEvent(
    event is PointerDownEvent ||
            event is PointerMoveEvent ||
            event is PointerUpEvent ||
            event is PointerCancelEvent
        ? event.copyWith(kind: PointerDeviceKind.touch)
        : event,
  );
}

/// What our own code of Android does for the apps, without Android.
class _Phone implements BinaryMessenger {
  _Phone(this._computer);
  final BinaryMessenger _computer;
  static const _codec = StandardMethodCodec();
  final _apps = <String, MessageHandler?>{};

  Json place = customers.quba;
  Timer? _saying;

  /// Another app begins, and nobody has asked it yet where it is.
  void rest() => _saying?.cancel();

  /// What the app handed over to the phone, in words for the desk.
  final said = ValueNotifier('');

  static bool _isOurs(String channel) => channel.startsWith('nawaina/');

  @override
  Future<ByteData?>? send(String channel, ByteData? message) => _isOurs(channel)
      ? Future.value(_codec.encodeSuccessEnvelope(_answer(channel, _codec.decodeMethodCall(message))))
      : _computer.send(channel, message);

  @override
  void setMessageHandler(String channel, MessageHandler? handler) =>
      _isOurs(channel) ? _apps[channel] = handler : _computer.setMessageHandler(channel, handler);

  @override
  Future<void> handlePlatformMessage(
    String channel,
    ByteData? data,
    PlatformMessageResponseCallback? callback,
  ) =>
      // ignore: deprecated_member_use
      _computer.handlePlatformMessage(channel, data, callback);

  Object? _answer(String channel, MethodCall call) {
    switch ((channel, call.method)) {
      case ('nawaina/location', 'find'):
        return {
          'state': 'on',
          'longitude': place['longitude'],
          'latitude': place['latitude'],
          'accuracy': 12.0,
        };
      case ('nawaina/work', 'check' || 'ask'):
        return {'location': 'always', 'notifications': true, 'battery': true};
      case ('nawaina/work', 'start'):
        // From here on a phone says where it is, again and again: an app forgets a place that is old.
        _saying?.cancel();
        _saying = Timer.periodic(const Duration(seconds: 1), (_) => standAt(place));
      case ('nawaina/work', 'stop'):
        _saying?.cancel();
      case ('nawaina/work', 'ring'):
        said.value = 'الهاتف يرنّ الآن';
      case ('nawaina/work', 'quiet'):
        said.value = '';
      case ('nawaina/work', 'say'):
        said.value = 'الهاتف ينطق الإرشاد الآن';
      case ('nawaina/phone', 'dial'):
        said.value = 'يفتح الهاتف لوحة الاتصال: \u2066${call.arguments}\u2069';
      case ('nawaina/phone', 'share'):
        said.value = 'يفتح الهاتف قائمة المشاركة';
      case ('nawaina/phone', 'version'):
        return '1.0.0';
      case ('nawaina/location' || 'nawaina/work', 'openSettings' || 'settings'):
        said.value = 'يفتح الهاتف صفحة الإعدادات';
        return true;
    }
    return null;
  }

  /// The phone found itself here. Both apps listen, each on its own channel.
  void standAt(Json now) {
    place = now;
    final call = MethodCall('position', {
      ...{'longitude': now['longitude'], 'latitude': now['latitude'], 'accuracy': 8.0, 'age': 0},
    });
    for (final handler in _apps.values) {
      unawaited(handler?.call(_codec.encodeMethodCall(call)));
    }
  }
}

/// Any six digits let [_me] in: the invented Nawaina of most tests begins behind the sign-in. The one of an applicant
/// has a sign-in of its own.
class _WithSignIn extends http.BaseClient {
  _WithSignIn(this._inner, this._me);
  final http.Client _inner;
  final Json? _me;

  /// Whether somebody came in here.
  bool isIn = false;

  @override
  Future<http.StreamedResponse> send(http.BaseRequest request) async {
    if (_me == null) {
      final answer = await _inner.send(request);
      if (request.url.path.endsWith('sign-in/sessions') && answer.statusCode == 201) isIn = true;
      return answer;
    }
    http.StreamedResponse answer(Object body) =>
        http.StreamedResponse(Stream.value(utf8.encode(jsonEncode(body))), 201);
    if (request.url.path.endsWith('sign-in/codes')) {
      final number = (jsonDecode((request as http.Request).body) as Json)['number'];
      final until = DateTime.now().add(const Duration(minutes: 5)).toUtc().toIso8601String();
      return answer({'number': number, 'expiresAt': until});
    }
    if (request.url.path.endsWith('sign-in/sessions')) {
      isIn = true;
      return answer({'token': 'a-token', 'person': _me});
    }
    return _inner.send(request);
  }
}

/// Which app stands in the window, and with whom.
enum _Who { customer, captain, applicant }

/// Without [act] it is only said.
typedef _Deed = ({String words, VoidCallback? act});

class _Desk extends StatefulWidget {
  const _Desk(this.phone);
  final _Phone phone;

  @override
  State<_Desk> createState() => _DeskState();
}

class _DeskState extends State<_Desk> {
  _Who _who = _Who.customer;
  bool _isNight = false;
  bool _isLarge = false;
  int _opened = 0;
  Widget? _app;
  Timer? _driving;

  /// The buttons say what can happen now, and the worlds tell nobody when that changes.
  late final Timer _looking = Timer.periodic(const Duration(milliseconds: 300), (_) => setState(() {}));

  customers.World _customer = customers.World();
  CorrectionsWorld _captain = CorrectionsWorld();
  JoiningWorld _applicant = JoiningWorld();
  _WithSignIn? _door;

  @override
  void initState() {
    super.initState();
    _looking.isActive;
    unawaited(_open(_who));
  }

  @override
  void dispose() {
    _looking.cancel();
    _driving?.cancel();
    super.dispose();
  }

  /// Begins again from nothing. An applicant always comes through the sign-in.
  Future<void> _open(_Who who, {bool isSignedIn = true}) async {
    _driving?.cancel();
    final today = DateTime.now();
    _customer = customers.World()
      ..about = {'gender': 'man', 'birthDate': null, 'photo': null, 'places': <Json>[]};
    _customer.rides = [_customer.past(1012, customers.hospital, at: today.subtract(const Duration(days: 1)))];
    _captain = CorrectionsWorld(balance: 248_00, most: 248_00)
      ..drove(1012, const Duration(hours: 20))
      ..drove(1011, const Duration(hours: 26), received: 150_00);
    _applicant = JoiningWorld();
    widget.phone
      ..rest()
      ..place = who == _Who.captain ? customers.market : customers.quba
      ..said.value = '';
    final (app, client, me) = switch (who) {
      _Who.customer => (MobileApp.customer, _WithSignIn(_customer.client, _customer.me), _customer.me),
      _Who.captain => (MobileApp.captain, _WithSignIn(_captain.client, _captain.me), _captain.me),
      _Who.applicant => (MobileApp.captain, _WithSignIn(_applicant.client, null), null),
    };
    client.isIn = isSignedIn && me != null;
    _door = client;
    FlutterSecureStorage.setMockInitialValues({
      if (isSignedIn && me != null) 'nawaina-signed-in': jsonEncode({'token': 'a-token', ...me}),
    });
    SharedPreferences.setMockInitialValues({'installed': true});
    final whole = await nawaina(app, client);
    setState(() {
      _who = who;
      _opened += 1;
      _app = whole;
    });
  }

  /// Along a straight way, one place in a second.
  void _drive(Json from, Json to, void Function(Json place) stands) {
    const steps = 12;
    var step = 0;
    _driving?.cancel();
    _driving = Timer.periodic(const Duration(seconds: 1), (timer) {
      step += 1;
      double between(String side) =>
          (from[side] as double) + ((to[side] as double) - (from[side] as double)) * step / steps;
      stands({'longitude': between('longitude'), 'latitude': between('latitude')});
      if (step == steps) timer.cancel();
    });
  }

  /// What somebody else would do now.
  List<_Deed> get _deeds => switch (_who) {
    _ when _door?.isIn == false => const [(words: 'اكتب أي رقم هاتف، والرمز 123456.', act: null)],
    _Who.customer => _toCustomer(_customer),
    _Who.captain => _toCaptain(_captain),
    _Who.applicant => _toApplicant(_applicant),
  };

  List<_Deed> _toCustomer(customers.World world) {
    final to = world.ride?['to'] as Json?;
    return switch (world.ride?['state']) {
      'searching' => [
        (
          words: 'كابتن يقبل الطلب',
          act: () {
            world.accept();
            _drive(customers.market, customers.quba, (place) {
              if (world.ride?['state'] != 'accepted') return;
              final now = DateTime.now().toUtc().toIso8601String();
              world.change({
                'captain': {...world.ride!['captain'] as Json, 'position': place, 'positionAt': now},
              });
            });
          },
        ),
      ],
      'accepted' => [(words: 'الكابتن يصل', act: world.arrive)],
      'arrived' => [(words: 'الكابتن يبدأ الرحلة', act: world.start)],
      'in_progress' => [
        (
          words: 'السيارة تسير إلى الوجهة',
          act: () => _drive(customers.quba, to!, (place) {
            if (world.ride?['state'] != 'in_progress') return;
            final now = DateTime.now().toUtc().toIso8601String();
            world.change({
              'captain': {...world.ride!['captain'] as Json, 'position': place, 'positionAt': now},
            });
          }),
        ),
        (words: 'الكابتن ينهي الرحلة', act: world.finish),
      ],
      _ => const [],
    };
  }

  List<_Deed> _toCaptain(CorrectionsWorld world) {
    if (world.offer != null) return [(words: 'كابتن آخر يأخذ الطلب', act: () => world.loseOffer('taken'))];
    final ride = world.ride;
    final cancel = (words: 'الزبون يلغي الرحلة', act: world.cancel);
    return switch (ride?['state']) {
      'accepted' => [
        (
          words: 'السيارة تسير إلى الزبون',
          act: () => _drive(widget.phone.place, meeting, widget.phone.standAt),
        ),
        cancel,
      ],
      'arrived' => [(words: 'رمز الزبون: ${world.code}', act: null), cancel],
      'in_progress' => [
        (
          words: 'السيارة تسير إلى الوجهة',
          act: () => _drive(widget.phone.place, ride!['to'] as Json, widget.phone.standAt),
        ),
      ],
      _ => [
        if (world.atWork) (words: 'زبون يطلب سيارة', act: () => world.order(seconds: 30)),
        if (world.handover?['state'] != 'waiting')
          (words: 'محل يشحن رصيدك 100', act: () => world.topUp(100_00)),
      ],
    };
  }

  List<_Deed> _toApplicant(JoiningWorld world) => [
    if (world.state == 'sent') ...[
      (words: 'المكتب يقبلك كابتنًا', act: world.activate),
      (words: 'المكتب يرفض الطلب', act: () => world.reject('السيارة أقدم من المسموح.')),
      (words: 'المكتب يعيد ورقة', act: () => world.sendBack(world.needed.first, 'الصورة غير واضحة.')),
    ],
  ];

  bool get _isCut => switch (_who) {
    _Who.customer => _customer.isCut,
    _Who.captain => _captain.isCut,
    _Who.applicant => _applicant.isCut,
  };

  void _cut() => switch (_who) {
    _Who.customer => _customer.isCut = !_customer.isCut,
    _Who.captain => _captain.isCut ? _captain.restore() : _captain.cut(),
    _Who.applicant => _applicant.isCut ? _applicant.restore() : _applicant.cut(),
  };

  @override
  Widget build(BuildContext context) => Directionality(
    textDirection: TextDirection.rtl,
    child: ColoredBox(
      color: const Color(0xFFDADDE2),
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            SizedBox(
              width: 210,
              child: SingleChildScrollView(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    const _Title('التطبيق'),
                    _Press('الزبون', () => _open(_Who.customer), isOn: _who == _Who.customer),
                    _Press('الكابتن', () => _open(_Who.captain), isOn: _who == _Who.captain),
                    _Press('كابتن جديد يسجّل', () => _open(_Who.applicant), isOn: _who == _Who.applicant),
                    if (_who != _Who.applicant)
                      _Press('ابدأ من تسجيل الدخول', () => _open(_who, isSignedIn: false)),
                    const _Title('الهاتف'),
                    _Press('بلا إنترنت', _cut, isOn: _isCut),
                    _Press('الوضع الليلي', () => setState(() => _isNight = !_isNight), isOn: _isNight),
                    _Press('أكبر نص', () => setState(() => _isLarge = !_isLarge), isOn: _isLarge),
                    ValueListenableBuilder(
                      valueListenable: widget.phone.said,
                      builder: (context, said, _) => said.isEmpty ? const SizedBox.shrink() : _Line(said),
                    ),
                    // Below the others, because their number changes: no button moves away under the mouse.
                    const _Title('ما يفعله غيرك'),
                    if (_deeds.isEmpty) const _Line('لا شيء الآن. تابع في الهاتف.'),
                    for (final (:words, :act) in _deeds) act == null ? _Line(words) : _Press(words, act),
                    const _Title('ليس هنا'),
                    const _Line(
                      'الخريطة مرسومة، والأسماء والأرقام مخترعة. لا صوت ولا كاميرا ولا لوحة مفاتيح.',
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: FittedBox(
                child: ClipRRect(
                  borderRadius: const BorderRadius.all(Radius.circular(28)),
                  // Apart, because a page of the app hides from a screen reader what stands before it: the buttons.
                  child: Semantics(
                    container: true,
                    child: SizedBox.fromSize(size: _screen, child: _inPhone(context)),
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    ),
  );

  static const _screen = Size(360, 740);
  static const _bars = EdgeInsets.symmetric(vertical: 24);

  Widget _inPhone(BuildContext context) => MediaQuery(
    data: MediaQueryData(
      size: _screen,
      devicePixelRatio: MediaQuery.devicePixelRatioOf(context),
      platformBrightness: _isNight ? Brightness.dark : Brightness.light,
      textScaler: TextScaler.linear(_isLarge ? 2 : 1),
      padding: _bars,
      viewPadding: _bars,
    ),
    child: Stack(
      fit: StackFit.expand,
      children: [
        const ColoredBox(color: Color(0xFFFFFFFF)),
        if (_app case final app?) KeyedSubtree(key: ValueKey(_opened), child: app),
        const IgnorePointer(child: CustomPaint(painter: _Bars())),
      ],
    ),
  );
}

/// Clock and battery above, and the line below.
class _Bars extends CustomPainter {
  const _Bars();

  @override
  void paint(Canvas canvas, Size size) {
    final grey = Paint()..color = const Color(0xFF808080);
    void bar(Rect rect) => canvas.drawRRect(RRect.fromRectAndRadius(rect, const Radius.circular(2)), grey);
    bar(const Rect.fromLTWH(22, 8, 28, 8));
    for (final left in [size.width - 74, size.width - 58, size.width - 42]) {
      bar(Rect.fromLTWH(left, 8, left > size.width - 50 ? 20 : 11, 8));
    }
    bar(Rect.fromCenter(center: Offset(size.width / 2, size.height - 12), width: 108, height: 4));
  }

  @override
  bool shouldRepaint(_Bars old) => false;
}

const _words = TextStyle(
  fontFamily: 'packages/nawaina_mobile/Alexandria',
  fontSize: 13,
  height: 1.5,
  color: Color(0xFF1A1920),
);

class _Title extends StatelessWidget {
  const _Title(this.text);
  final String text;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(top: 14, bottom: 6),
    child: Text(text, style: _words.copyWith(fontWeight: FontWeight.w700)),
  );
}

class _Line extends StatelessWidget {
  const _Line(this.text);
  final String text;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: 6),
    child: Text(text, style: _words.copyWith(fontSize: 12)),
  );
}

class _Press extends StatelessWidget {
  const _Press(this.text, this.act, {this.isOn = false});
  final String text;
  final VoidCallback act;
  final bool isOn;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: 6),
    child: Semantics(
      button: true,
      child: MouseRegion(
        cursor: SystemMouseCursors.click,
        child: GestureDetector(
          onTap: act,
          child: DecoratedBox(
            decoration: BoxDecoration(
              color: isOn ? LookColours.day.brand : const Color(0xFFFFFFFF),
              borderRadius: const BorderRadius.all(Radius.circular(10)),
            ),
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
              child: Text(text, style: _words),
            ),
          ),
        ),
      ),
    ),
  );
}
