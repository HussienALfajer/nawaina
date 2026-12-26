import 'dart:async';

import 'package:material_ui/material_ui.dart';

import 'package:nawaina_mobile/src/app.dart';
import 'package:nawaina_mobile/src/amount.dart';
import 'package:nawaina_mobile/src/button.dart';
import 'package:nawaina_mobile/src/choices.dart';
import 'package:nawaina_mobile/src/field.dart';
import 'package:nawaina_mobile/src/generated/look.dart';
import 'package:nawaina_mobile/src/look_choice.dart';
import 'package:nawaina_mobile/src/look_icon.dart';
import 'package:nawaina_mobile/src/noon.dart';
import 'package:nawaina_mobile/src/notice.dart';
import 'package:nawaina_mobile/src/pressable.dart';
import 'package:nawaina_mobile/src/pull.dart';
import 'package:nawaina_mobile/src/rows.dart';
import 'package:nawaina_mobile/src/seat.dart';
import 'package:nawaina_mobile/src/seat_look.dart';
import 'package:nawaina_mobile/src/sheet.dart';
import 'package:nawaina_mobile/src/tab_bar.dart';
import 'package:nawaina_mobile/src/theme.dart';
import 'package:nawaina_mobile/src/ticket.dart';

import 'examples.dart';

void _nothing() {}

/// Every piece of the screens in every state of docs/specs/M0.3-design-system.md, with invented people.
class PiecesApp extends StatelessWidget {
  const PiecesApp({required this.choice, this.name, super.key});

  final LookChoice choice;

  /// A long one takes the place of each name that can come from a person, to see whether it fits.
  final String? name;

  @override
  Widget build(BuildContext context) => NawainaLook(
    choice: choice,
    onGenerateTitle: (_) => 'صفحة القطع',
    home: _Page(choice: choice, name: name),
  );
}

class _Page extends StatefulWidget {
  const _Page({required this.choice, required this.name});

  final LookChoice choice;
  final String? name;

  @override
  State<_Page> createState() => _PageState();
}

class _PageState extends State<_Page> {
  late final _passenger = widget.name ?? 'هبة';
  late final _place = widget.name ?? 'كراج البولمان';
  late final _company = widget.name ?? 'رُبى للنقل';
  late final _yellowCar = widget.name ?? 'تكسي أصفر';

  late final _empty = TextEditingController();
  late final _name = TextEditingController(text: _passenger);
  late final _searched = TextEditingController(text: 'قلعة');
  late final _phone = TextEditingController(text: '0900 000');
  late final _saved = TextEditingController();

  bool _isOffline = false;
  int _orders = 0;
  Completer<void>? _answer;
  int _car = 0;
  int _tab = 0;
  final _chosenSeats = <int, int?>{30: 11, 35: 11, 45: 11};

  @override
  void dispose() {
    for (final field in [_empty, _name, _searched, _phone, _saved]) {
      field.dispose();
    }
    super.dispose();
  }

  Future<void> _order() {
    setState(() => _orders += 1);
    return (_answer = Completer<void>()).future;
  }

  void _reply() {
    if (_answer case final answer? when !answer.isCompleted) answer.complete();
  }

  @override
  Widget build(BuildContext context) {
    final colours = coloursOf(context);
    final text = LookType.text.copyWith(color: colours.ink);
    return Scaffold(
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(LookSpace.edge),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            spacing: LookSpace.apart,
            children: [
              Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                spacing: LookSpace.near,
                children: [
                  Semantics(
                    header: true,
                    child: Text('صفحة القطع', style: LookType.screenTitle.copyWith(color: colours.ink)),
                  ),
                  Text(
                    'كل قطعة تُبنى منها شاشات نوينا، في كل حالاتها. الأسماء والأرقام مخترعة.',
                    style: text,
                  ),
                  Text('المظهر', style: LookType.label.copyWith(color: colours.ink)),
                  _lookSetting(),
                ],
              ),
              _buttons(),
              _pulls(text),
              _fields(),
              _choices(),
              _rows(),
              _notices(),
              _sheets(text),
              _tickets(),
              _seats(),
              _plans(),
              _tabs(),
              _noons(text),
              _icons(),
            ],
          ),
        ),
      ),
    );
  }

  Widget _lookSetting() => ValueListenableBuilder(
    valueListenable: widget.choice,
    builder: (context, look, _) => Wrap(
      spacing: LookSpace.tight,
      runSpacing: LookSpace.tight,
      children: [
        for (final (value, name) in [
          (ThemeMode.light, 'فاتح'),
          (ThemeMode.dark, 'داكن'),
          (ThemeMode.system, 'كالجهاز'),
        ])
          Pressable(
            label: name,
            isChecked: look == value,
            corners: const BorderRadius.all(LookCorner.tile),
            onPress: () => unawaited(widget.choice.choose(value)),
            child: Container(
              constraints: const BoxConstraints(minHeight: LookSize.touch),
              padding: const EdgeInsets.symmetric(horizontal: LookSpace.near),
              decoration: BoxDecoration(
                color: coloursOf(context).card,
                borderRadius: const BorderRadius.all(LookCorner.tile),
                border: Border.all(
                  color: look == value ? coloursOf(context).ink : coloursOf(context).edge,
                  width: look == value ? 2.5 : 1,
                ),
              ),
              child: Center(
                widthFactor: 1,
                heightFactor: 1,
                child: Text(
                  name,
                  style: (look == value ? LookType.strong : LookType.text).copyWith(
                    color: coloursOf(context).ink,
                  ),
                ),
              ),
            ),
          ),
      ],
    ),
  );

  Widget _buttons() => const _Piece('الزر', {
    'رئيسي': Button(text: 'احجز المقعد', onPress: _nothing),
    'على الأصفر': _OnBrand(
      child: Button(text: 'رحلة جديدة', kind: ButtonKind.onBrand, onPress: _nothing),
    ),
    'ثانوي': Button(text: 'شارك رحلتك', kind: ButtonKind.secondary, onPress: _nothing),
    'خطر': Button(text: 'ألغِ الرحلة', kind: ButtonKind.danger, onPress: _nothing),
    'اتصال': Button(text: 'اتصل بالكابتن', kind: ButtonKind.call, onPress: _nothing),
    'هادئ': Button(text: 'أخبرنا ماذا حدث', kind: ButtonKind.quiet, onPress: _nothing),
    'تحميل': Button(text: 'نحجز المقعد…', busy: true, onPress: _nothing),
    'قبل الاختيار': Button(text: 'احجز المقعد', missing: 'اختر مقعدًا أولًا', onPress: _nothing),
    'بلا إنترنت': Button(text: 'احجز المقعد', offline: true, onPress: _nothing),
  });

  Widget _pulls(TextStyle text) {
    const words = 'اسحب لتطلب الآن';
    const sending = 'نرسل طلبك…';
    Future<void> answered() async {}
    return _Piece('زر السحب', {
      'عادي': _Stack([
        Pull(text: words, sending: sending, onOrder: _order, offline: _isOffline),
        Text(
          'للتجربة: بعد السحب ينتظر الزر الرد. اضغط «أجب» ليصل.',
          style: LookType.small.copyWith(color: coloursOf(context).soft),
        ),
        Text('الطلبات: $_orders', style: text),
        Button(text: 'أجب', kind: ButtonKind.quiet, onPress: _reply),
        Button(
          text: _isOffline ? 'أعد الإنترنت' : 'اقطع الإنترنت',
          kind: ButtonKind.quiet,
          onPress: () => setState(() => _isOffline = !_isOffline),
        ),
      ]),
      'خطأ': _Stack([
        Pull(text: 'اسحب مرة ثانية', sending: sending, onOrder: answered),
        const Notice(kind: NoticeKind.error, text: 'لم يصل طلبك. لم تُطلب أي سيارة. اسحب مرة ثانية.'),
      ]),
      'بلا إنترنت': Pull(text: words, sending: sending, onOrder: answered, offline: true),
      'قبل الاختيار': Pull(text: words, sending: sending, onOrder: answered, missing: 'اختر وجهتك أولًا'),
      'انتظار كابتن': const WaitingButton('نبحث عن سيارة…', pull: 'اسحب لتطلب الآن'),
    });
  }

  Widget _fields() => _Piece('حقل الكتابة', {
    'فارغ': Field(label: 'اسم الراكب', controller: _empty, example: 'مثل: هبة'),
    'مكتوب': Field(label: 'اسم الراكب', controller: _name),
    'يبحث': Field(label: 'إلى أين؟', icon: LookIcons.search, controller: _searched, searching: 'نبحث…'),
    'خطأ': Field(
      label: 'رقم الهاتف',
      kind: FieldKind.phone,
      controller: _phone,
      error: 'الرقم ناقص. اكتب عشرة أرقام تبدأ بـ 09.',
    ),
    'بلا إنترنت': Field(
      label: 'إلى أين؟',
      icon: LookIcons.search,
      controller: _saved,
      example: 'ابحث في الأماكن المحفوظة',
      offline: 'بلا إنترنت نبحث في أماكن هاتفك فقط.',
    ),
  });

  Widget _choices() {
    final yellow = Choice(value: 0, title: _yellowCar, text: 'أربعة ركاب', price: 25_000);
    const own = Choice(value: 1, title: 'سيارة خاصة', text: 'مرخّصة ومكيّفة', price: 32_000);
    return _Piece('بطاقة الاختيار', {
      'عادي': Choices(
        chosen: _car,
        onChoose: (car) => setState(() => _car = car),
        choices: [
          yellow,
          own,
          const Choice(value: 2, title: 'سيارة كبيرة', unavailable: 'لا توجد واحدة قريبة الآن'),
        ],
      ),
      'تحميل': _Arrival(
        before: const LoadingChoices(count: 3, hasPrice: true),
        after: Choices(
          chosen: 0,
          onChoose: (_) {},
          choices: [
            yellow,
            const Choice(value: 1, title: 'سيارة خاصة', text: 'مكيّفة', price: 1_240_000),
            const Choice(value: 2, title: 'سيارة كبيرة', unavailable: 'لا توجد الآن'),
          ],
        ),
      ),
      'خطأ': const Notice(
        kind: NoticeKind.error,
        text: 'لم نحسب السعر. لا نعرض سعرًا قديمًا.',
        action: (text: 'احسبه من جديد', onPress: _nothing),
      ),
      'بلا إنترنت': const Notice(
        kind: NoticeKind.offline,
        text: 'يظهر السعر حين يعود الاتصال. اختيارك محفوظ.',
      ),
      'فارغ': Nothing(
        picture: Nothing.icon(context, LookIcons.coach),
        title: 'لا رحلات في هذا اليوم',
        text: 'جرّب يومًا قريبًا.',
      ),
    });
  }

  Widget _rows() {
    final rows = RowList(
      children: [
        ListRow(place: 'bus_station', title: _place, text: '4.1 كم', end: '12 دقيقة', onPress: _nothing),
        const ListRow(
          place: 'landmark',
          title: 'قلعة حلب',
          text: '3.2 كم',
          end: '9 دقائق',
          onPress: _nothing,
        ),
        const ListRow(
          place: 'university',
          title: 'جامعة حلب',
          text: '5.0 كم',
          end: '14 دقيقة',
          onPress: _nothing,
        ),
      ],
    );
    return _Piece('سطر القائمة', {
      'عادي': rows,
      'تحميل': _Arrival(before: const LoadingRows(count: 3, hasEnd: true), after: rows),
      'خطأ': RowList(
        children: [
          Nothing(
            picture: Nothing.icon(context, LookIcons.warning),
            title: 'لم تُفتح القائمة',
            text: 'العطل عندنا، لا في هاتفك.',
            button: const Button(text: 'أعد المحاولة', isCompact: true, onPress: _nothing),
          ),
        ],
      ),
      'بلا إنترنت': _Stack([
        const Notice(kind: NoticeKind.offline, text: 'هذه أماكن محفوظة على هاتفك.'),
        RowList(
          children: [
            ListRow(place: 'bus_station', title: _place, text: 'محفوظ', onPress: _nothing),
            const ListRow(place: 'hospital', title: 'مشفى الجامعة', text: 'محفوظ', onPress: _nothing),
          ],
        ),
      ]),
      'فارغ': const RowList(
        children: [
          Nothing(
            picture: PlaceTile('unknown'),
            title: 'لم نجد هذا المكان',
            text: 'اكتب معلمًا قريبًا منه، أو ضعه على الخريطة.',
          ),
        ],
      ),
    });
  }

  static const _retry = Button(text: 'أعد المحاولة', onPress: _nothing);

  Widget _notices() => const _Piece('التنبيه', {
    'معلومة': Notice(kind: NoticeKind.information, text: 'الكابتن ينتظرك. ثلاث دقائق بلا أجر.'),
    'نجاح': Notice(kind: NoticeKind.success, text: 'وصل الدفع. تذكرتك جاهزة.'),
    'تحذير': Notice(kind: NoticeKind.warning, text: 'بجانبك رجل. اختر مقعدًا آخر إن أردت.'),
    'خطأ': Notice(
      kind: NoticeKind.error,
      text: 'لم يصل طلبك. لم تُطلب أي سيارة.',
      action: (text: 'أعد المحاولة', onPress: _nothing),
    ),
    'بلا إنترنت': Notice(kind: NoticeKind.offline, text: 'ما تراه من الساعة 10:42.'),
  });

  List<Widget> _cancelling(TextStyle text, VoidCallback close) => [
    Text('الكابتن في الطريق إليك.', style: text),
    Button(text: 'أبقِ الرحلة', onPress: close),
    Button(text: 'ألغِ الرحلة', kind: ButtonKind.danger, onPress: close),
  ];

  Widget _sheets(TextStyle text) => _Piece('الورقة', {
    'عادي': Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: LookSpace.close,
      children: [
        _BehindSheet('هل تلغي الرحلة؟', _cancelling(text, _nothing)),
        Button(
          text: 'افتح الورقة',
          kind: ButtonKind.secondary,
          onPress: () => unawaited(
            showSheet<void>(
              context,
              title: 'هل تلغي الرحلة؟',
              children: (context) => _cancelling(text, () => Navigator.of(context).pop()),
            ),
          ),
        ),
      ],
    ),
    'تحميل': const _BehindSheet('كيف تدفع؟', [Loading('نفتح طرق الدفع…')]),
    'خطأ': const _BehindSheet('كيف تدفع؟', [
      Notice(kind: NoticeKind.error, text: 'لم تُفتح طرق الدفع. حجزك محفوظ كما هو.'),
      _retry,
    ]),
    'بلا إنترنت': const _BehindSheet('هل تلغي الرحلة؟', [
      Notice(kind: NoticeKind.offline, text: 'لا يصل الإلغاء إلى الكابتن الآن. اتصل به.'),
      Button(text: 'اتصل بالكابتن', kind: ButtonKind.call, onPress: _nothing),
    ]),
    'فارغ': _BehindSheet('رسائلك', [
      Nothing(
        picture: Nothing.icon(context, LookIcons.messages),
        title: 'لا رسائل بعد',
        text: 'اكتب للكابتن أين تقف.',
      ),
    ]),
  });

  Widget _tickets() {
    final journey = journeyWith(_company);
    Widget ticket(List<Widget> children, {bool isCancelled = false}) => _OnBrand(
      child: Ticket(
        journey: journey,
        passenger: _passenger,
        seat: 14,
        isCancelled: isCancelled,
        children: children,
      ),
    );
    Widget paper(Widget child) => _OnBrand(child: BlankTicket(children: [child]));
    final price = amount(90_000);
    return _Piece('التذكرة', {
      'جاهزة': ticket(const [_ExampleCode()]),
      'بلا إنترنت': ticket(const [
        Notice(kind: NoticeKind.success, text: 'محفوظة على هاتفك. تعمل بلا إنترنت.'),
        _ExampleCode(),
      ]),
      'ملغاة': ticket([
        Text(
          'أُلغيت يوم الأربعاء. يعود إليك $price.',
          style: LookType.text.copyWith(color: LookColours.day.ink),
        ),
      ], isCancelled: true),
      'تحميل': paper(const Loading('نفتح تذكرتك…')),
      'خطأ': paper(
        Builder(
          builder: (context) => Nothing(
            picture: Nothing.icon(context, LookIcons.warning),
            title: 'لم تُفتح التذكرة',
            text: 'حجزك محفوظ عند الشركة. أعطهم اسمك ورقم هاتفك.',
            button: const Button(text: 'أعد المحاولة', isCompact: true, onPress: _nothing),
          ),
        ),
      ),
      'فارغ': paper(
        Builder(
          builder: (context) => Nothing(
            picture: Nothing.icon(context, LookIcons.tickets),
            title: 'لا تذاكر بعد',
            text: 'حين تحجز مقعدًا تجد تذكرته هنا.',
          ),
        ),
      ),
      'حجز غير مدفوع': _OnBrand(
        child: BookingCard(
          journey: journey,
          children: [
            Notice(
              kind: NoticeKind.warning,
              text: 'بانتظار الدفع. ادفع $price في مكتب الشركة قبل السادسة مساءً.',
            ),
          ],
        ),
      ),
    });
  }

  Widget _seats() {
    Widget one(int number, SeatLook look, {bool isLost = false, bool isStale = false}) => Align(
      alignment: AlignmentDirectional.centerStart,
      child: SizedBox(
        width: LookSize.seat,
        child: Seat(number: number, look: look, isLost: isLost, isStale: isStale, onPress: _nothing),
      ),
    );
    return _Piece('المقعد', {
      'فارغ': one(4, SeatLook.free),
      'اخترته': one(11, SeatLook.chosen),
      'محجوز لرجل': one(5, SeatLook.man),
      'محجوز لامرأة': one(2, SeatLook.woman),
      'محجوز مؤقتًا': one(9, SeatLook.held),
      'لا يُباع هنا': one(12, SeatLook.unsold),
      'تحميل': const Align(
        alignment: AlignmentDirectional.centerStart,
        child: SizedBox(width: LookSize.seat, child: SeatPicture(look: null)),
      ),
      'سبقك أحد': one(8, SeatLook.woman, isLost: true),
      'بلا إنترنت': Opacity(opacity: 0.55, child: one(6, SeatLook.free, isStale: true)),
    });
  }

  Widget _plans() => _Piece('البولمان', {
    for (final MapEntry(key: seats, value: rows) in coaches.entries)
      '$seats مقعدًا': SeatPlan(
        rows: rows,
        look: (seat) => seat == _chosenSeats[seats] ? SeatLook.chosen : lookOf(seat),
        onChoose: (seat) => setState(() => _chosenSeats[seats] = seat == _chosenSeats[seats] ? null : seat),
      ),
    'تحميل': LoadingSeatPlan(rows: front),
    'سبقك أحد': SeatPlan(
      rows: front,
      look: (seat) => seat == 8 ? SeatLook.woman : lookOf(seat),
      lost: 8,
      onChoose: (_) {},
    ),
    'بلا إنترنت': SeatPlan(
      rows: front,
      look: lookOf,
      onChoose: (_) {},
      staleNotice: 'المقاعد كما كانت الساعة 10:42. الحجز يحتاج إلى الاتصال.',
    ),
    'فارغ': const Nothing(
      picture: NoSeat(),
      title: 'لا مقاعد فارغة',
      text: 'رحلة 09:00 فيها مقاعد.',
      button: Button(text: 'افتح رحلة 09:00', isCompact: true, onPress: _nothing),
    ),
  });

  Widget _tabs() => _Piece('شريط التبويب', {
    'عادي': LookTabBar(
      chosen: _tab,
      onChoose: (tab) => setState(() => _tab = tab),
      tabs: [
        LookTab(id: 0, icon: LookIcons.home, word: 'الرئيسية'),
        LookTab(id: 1, icon: LookIcons.tickets, word: 'تذاكر'),
        LookTab(id: 2, icon: LookIcons.messages, word: 'رسائل'),
        LookTab(id: 3, icon: LookIcons.account, word: 'حسابك'),
      ],
    ),
  });

  Widget _noons(TextStyle text) => _Piece('النون', {
    'تحميل': const Loading('نفتح تذكرتك…'),
    'على الأصفر': _OnBrand(
      child: Column(
        spacing: LookSpace.near,
        children: [
          const FillingNoon.large(isOnBrand: true),
          Text('تُفتح نوينا…', style: text.copyWith(color: LookColours.day.onBrand)),
        ],
      ),
    ),
    'انتظار كابتن': const Waiting('نبحث عن كابتن قريب…'),
  });

  Widget _icons() {
    final colours = coloursOf(context);
    Widget named(Widget icon, String name) => SizedBox(
      width: MediaQuery.textScalerOf(context).scale(96),
      child: Column(
        spacing: LookSpace.hair,
        children: [
          icon,
          Text(
            name,
            textAlign: TextAlign.center,
            style: LookType.small.copyWith(color: colours.ink),
          ),
        ],
      ),
    );
    return _Piece('الأيقونات', {
      'أنواع الأماكن': Wrap(
        spacing: LookSpace.tight,
        runSpacing: LookSpace.near,
        children: [
          for (final MapEntry(key: type, value: name) in placeTypes.entries)
            named(PlaceTile(type, key: ValueKey('place/$type')), name),
        ],
      ),
      'الخدمات والتبويب، عادية ثم مختارة': Wrap(
        spacing: LookSpace.tight,
        runSpacing: LookSpace.near,
        children: [
          for (final (icon, name) in services)
            named(
              Row(
                mainAxisAlignment: MainAxisAlignment.center,
                spacing: LookSpace.near,
                children: [
                  ChosenIcon(icon, isChosen: false, colours: colours),
                  // Never yellow: it must not look like a tab that is chosen.
                  if (icon != LookIcons.emergency) ChosenIcon(icon, isChosen: true, colours: colours),
                ],
              ),
              name,
            ),
        ],
      ),
    });
  }
}

/// A piece, and each of its states with the name below it.
class _Piece extends StatelessWidget {
  const _Piece(this.name, this.states);

  final String name;
  final Map<String, Widget> states;

  @override
  Widget build(BuildContext context) {
    final colours = coloursOf(context);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: LookSpace.edge,
      children: [
        Semantics(
          header: true,
          child: Text(name, style: LookType.cardTitle.copyWith(color: colours.ink)),
        ),
        for (final MapEntry(key: state, value: piece) in states.entries)
          Column(
            key: ValueKey('$name/$state'),
            crossAxisAlignment: CrossAxisAlignment.stretch,
            spacing: LookSpace.tight,
            children: [
              piece,
              Text(
                state,
                style: LookType.label.copyWith(color: colours.ink, fontWeight: FontWeight.w700),
              ),
            ],
          ),
      ],
    );
  }
}

class _Stack extends StatelessWidget {
  const _Stack(this.children);

  final List<Widget> children;

  @override
  Widget build(BuildContext context) =>
      Column(crossAxisAlignment: CrossAxisAlignment.stretch, spacing: LookSpace.close, children: children);
}

/// An area of yellow.
class _OnBrand extends StatelessWidget {
  const _OnBrand({required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.all(LookSpace.near),
    decoration: BoxDecoration(
      color: coloursOf(context).brand,
      borderRadius: const BorderRadius.all(LookCorner.choice),
    ),
    child: child,
  );
}

class _BehindSheet extends StatelessWidget {
  const _BehindSheet(this.title, this.children);

  final String title;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) => Container(
    // What the veil leaves of the screen.
    padding: const EdgeInsets.only(top: 64),
    clipBehavior: Clip.antiAlias,
    decoration: BoxDecoration(
      color: Color.alphaBlend(coloursOf(context).veil, coloursOf(context).ground),
      borderRadius: const BorderRadius.all(LookCorner.card),
    ),
    child: SheetPaper(title: title, onClose: _nothing, children: children),
  );
}

/// Shows what comes after the places that are held free.
class _Arrival extends StatefulWidget {
  const _Arrival({required this.before, required this.after});

  final Widget before;
  final Widget after;

  @override
  State<_Arrival> createState() => _ArrivalState();
}

class _ArrivalState extends State<_Arrival> {
  bool _hasArrived = false;

  @override
  Widget build(BuildContext context) => _Stack([
    if (_hasArrived) widget.after else widget.before,
    Button(
      text: _hasArrived ? 'أعد التحميل' : 'أظهر المحتوى',
      kind: ButtonKind.quiet,
      onPress: () => setState(() => _hasArrived = !_hasArrived),
    ),
  ]);
}

/// A picture of a code. It cannot be scanned: the real one comes with the ticket (COACH-4).
class _ExampleCode extends StatelessWidget {
  const _ExampleCode();

  @override
  Widget build(BuildContext context) => Semantics(
    image: true,
    label: 'رمز التذكرة',
    child: Center(
      child: CustomPaint(size: const Size.square(132), painter: _CodePicture(coloursOf(context).ink)),
    ),
  );
}

class _CodePicture extends CustomPainter {
  _CodePicture(this.colour);

  final Color colour;

  @override
  void paint(Canvas canvas, Size size) {
    canvas.scale(size.width / 21);
    final paint = Paint()
      ..color = colour
      ..isAntiAlias = false;
    void corner(double x, double y) {
      canvas
        ..drawRect(
          Rect.fromLTWH(x + 0.5, y + 0.5, 6, 6),
          Paint()
            ..color = colour
            ..style = PaintingStyle.stroke
            ..strokeWidth = 1,
        )
        ..drawRect(Rect.fromLTWH(x + 2, y + 2, 3, 3), paint);
    }

    corner(0, 0);
    corner(14, 0);
    corner(0, 14);
    for (var y = 0; y < 21; y += 1) {
      for (var x = 0; x < 21; x += 1) {
        final isCorner = (x < 8 && y < 8) || (x > 12 && y < 8) || (x < 8 && y > 12);
        if (!isCorner && (x * 7 + y * 13 + x * y) % 5 < 2) {
          canvas.drawRect(Rect.fromLTWH(x.toDouble(), y.toDouble(), 1, 1), paint);
        }
      }
    }
  }

  @override
  bool shouldRepaint(_CodePicture old) => old.colour != colour;
}
