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
}
