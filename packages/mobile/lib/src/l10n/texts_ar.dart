// ignore: unused_import
import 'package:intl/intl.dart' as intl;

import 'texts.dart';

// ignore_for_file: type=lint

/// The translations for Arabic (`ar`).
class TextsAr extends Texts {
  TextsAr([String locale = 'ar']) : super(locale);

  @override
  String get customer => 'نوينا';

  @override
  String get captain => 'نوينا كابتن';

  @override
  String get title => 'فحص الاتصال';

  @override
  String get nothingYet => 'لم تجرّب الاتصال بعد.';

  @override
  String get tryIt => 'جرّب الاتصال';

  @override
  String get waiting => 'جارٍ الاتصال…';

  @override
  String get slow => 'الاتصال بطيء، ما زلنا نحاول…';

  @override
  String saved(String number, String time) {
    return 'وصل طلبك وحُفظ برقم $number عند الساعة $time بتوقيت سوريا.';
  }

  @override
  String get notReachable => 'تعذّر الوصول إلى نوينا. تحقق من الإنترنت ثم أعد المحاولة.';

  @override
  String get databaseDown => 'نوينا تعمل، لكن حفظ الطلب تعذّر الآن. أعد المحاولة بعد قليل.';

  @override
  String unexpected(String code) {
    return 'حدث خطأ غير متوقع. أعد المحاولة، وإن تكرر فأرسل لنا هذا الرمز: $code';
  }

  @override
  String get retry => 'أعد المحاولة';

  @override
  String get offline => 'بلا إنترنت';

  @override
  String get waitsForInternet => 'ينتظر الإنترنت';

  @override
  String get clear => 'امسح';

  @override
  String get close => 'أغلق';

  @override
  String get loading => 'جارٍ التحميل…';

  @override
  String seat(String number, String look) {
    return 'المقعد $number، $look';
  }

  @override
  String get seatFree => 'فارغ';

  @override
  String get seatChosen => 'اخترته';

  @override
  String get seatMan => 'محجوز لرجل';

  @override
  String get seatWoman => 'محجوز لامرأة';

  @override
  String get seatHeld => 'محجوز مؤقتًا';

  @override
  String get seatUnsold => 'لا يُباع هنا';

  @override
  String seatLost(String number) {
    return 'سبقك أحد إلى المقعد $number. لم يُحجز لك شيء. اختر غيره.';
  }

  @override
  String get coachDriver => 'السائق';

  @override
  String get coachDoor => 'الباب';

  @override
  String get from => 'من';

  @override
  String get to => 'إلى';

  @override
  String get passenger => 'الراكب';

  @override
  String get seatOfTicket => 'المقعد';

  @override
  String get cancelled => 'ملغاة';

  @override
  String get notPaid => 'حجز غير مدفوع';

  @override
  String get currency => 'ل.س';

  @override
  String get comma => '، ';
}
