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
  String get signedOutByOtherPhone => 'دخلت من هاتف آخر، فخرجنا من هنا.';

  @override
  String get signedOut => 'انتهى دخولك. ادخل من جديد.';

  @override
  String get back => 'رجوع';

  @override
  String get captainMark => 'كابتن';

  @override
  String get welcome => 'أهلًا بك';

  @override
  String get welcomeCaptain => 'أهلًا بك كابتن';

  @override
  String get writeNumber => 'اكتب رقم هاتفك لنرسل إليه رمز الدخول.';

  @override
  String get phoneNumber => 'رقم الهاتف';

  @override
  String changeCountry(String country, String code) {
    return 'الدولة $country $code، غيّرها';
  }

  @override
  String countryNow(String country, String code) {
    return '$country $code. اضغط الرمز لتغيّر الدولة.';
  }

  @override
  String digitsMissing(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'بقي $count رقم',
      many: 'بقي $count رقمًا',
      few: 'بقي $count أرقام',
      two: 'بقي رقمان',
      one: 'بقي رقم واحد',
    );
    return '$_temp0. تكتبه بالصفر أو بدونه.';
  }

  @override
  String get completeNumber => 'أكمل الرقم.';

  @override
  String get completeNumberZero => 'أكمل الرقم. تكتبه بالصفر أو بدونه.';

  @override
  String sendTo(String number) {
    return 'نرسل رسالة إلى $number';
  }

  @override
  String isItYours(String country) {
    return '$country. تأكد أنه رقمك.';
  }

  @override
  String tooLong(String country, int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'احذف $count رقم',
      many: 'احذف $count رقمًا',
      few: 'احذف $count أرقام',
      two: 'احذف رقمين',
      one: 'احذف رقمًا واحدًا',
    );
    return 'الرقم أطول من أرقام $country. $_temp0.';
  }

  @override
  String unknownRange(String country, String digits) {
    return 'لا نعرف أرقام جوال في $country تبدأ بـ $digits. راجع أول الرقم.';
  }

  @override
  String get sendCode => 'أرسل الرمز';

  @override
  String get sendCodeAnyway => 'الرقم صحيح، أرسل الرمز';

  @override
  String get numberFirst => 'اكتب رقمك أولًا';

  @override
  String get numberIncomplete => 'أكمل رقمك أولًا';

  @override
  String get numberWrong => 'راجع الرقم أولًا';

  @override
  String get tooManyMessages => 'أرسلنا اليوم كل الرسائل المسموحة لهذا الرقم. جرّب غدًا.';

  @override
  String get noMessagesNow => 'لا نستطيع إرسال رمز الآن. جرّب بعد ساعة.';

  @override
  String get notCaptain => 'هذا الرقم ليس لكابتن في نوينا. تأكد منه، أو اتصل بنا.';

  @override
  String get chooseCountry => 'اختر الدولة';

  @override
  String get countryNameOrCode => 'اسم الدولة أو رمزها';

  @override
  String get noSuchCountry => 'لا توجد دولة بهذا الاسم. جرّب الرمز، مثل 963.';

  @override
  String get becomeCaptain => 'كيف أصير كابتنًا في نوينا؟';

  @override
  String get joinTitle => 'كن كابتنًا معنا';

  @override
  String get joinPapers => 'جهّز هذه الأوراق، ثم اتصل بنا:';

  @override
  String get joinIdentity => 'الهوية';

  @override
  String get joinLicence => 'رخصة القيادة';

  @override
  String get joinRecord => 'ورقة «لا حكم عليه» حديثة';

  @override
  String get joinCar => 'أوراق السيارة وصور لها';

  @override
  String get joinThen => 'نراجعها ونقابلك ونفحص السيارة، ثم نفتح حسابك.';

  @override
  String get understood => 'فهمت';

  @override
  String get writeCode => 'اكتب الرمز';

  @override
  String codeSentTo(String number) {
    return 'أرسلناه برسالة إلى $number';
  }

  @override
  String codeDigits(int count) {
    return 'رمز الدخول، كتبت $count من 6';
  }

  @override
  String get eraseDigit => 'امسح رقمًا';

  @override
  String get checkingCode => 'نتأكد من الرمز…';

  @override
  String newCodeAfter(int seconds) {
    String _temp0 = intl.Intl.pluralLogic(
      seconds,
      locale: localeName,
      other: '$seconds ثانية',
      many: '$seconds ثانية',
      few: '$seconds ثوانٍ',
      two: 'ثانيتين',
      one: 'ثانية واحدة',
    );
    return 'لم يصل؟ اطلب رمزًا جديدًا بعد $_temp0';
  }

  @override
  String get sendNewCode => 'أرسل رمزًا جديدًا';

  @override
  String get pasteCode => 'الصق الرمز المنسوخ';

  @override
  String get nothingToPaste => 'لا يوجد رمز من 6 أرقام فيما نسخته.';

  @override
  String wrongCode(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'بقيت لك $count محاولة',
      many: 'بقيت لك $count محاولة',
      few: 'بقيت لك $count محاولات',
      two: 'بقيت لك محاولتان',
      one: 'بقيت لك محاولة واحدة',
    );
    return 'الرمز غير صحيح. $_temp0.';
  }

  @override
  String deadCode(String count) {
    return 'توقف الرمز بعد $count محاولات. اطلب رمزًا جديدًا.';
  }

  @override
  String get oldCode => 'انتهى وقت الرمز. اطلب رمزًا جديدًا.';

  @override
  String get aboutYou => 'عرّفنا بنفسك';

  @override
  String get whoSeesName => 'يرى الكابتن اسمك الأول فقط.';

  @override
  String get firstName => 'الاسم الأول';

  @override
  String get lastName => 'الكنية';

  @override
  String get firstNameExample => 'خالد';

  @override
  String get lastNameExample => 'الحسن';

  @override
  String get gender => 'الجنس';

  @override
  String get man => 'رجل';

  @override
  String get woman => 'امرأة';

  @override
  String get birthDate => 'تاريخ الميلاد';

  @override
  String get birthDateFor => 'اختياري، للسفر والعمرة';

  @override
  String get yourBirthDate => 'تاريخ ميلادك';

  @override
  String get withoutBirthDate => 'بلا تاريخ';

  @override
  String get day => 'اليوم';

  @override
  String get monthLabel => 'الشهر';

  @override
  String get year => 'السنة';

  @override
  String month(String month) {
    String _temp0 = intl.Intl.selectLogic(month, {
      'm1': 'كانون الثاني',
      'm2': 'شباط',
      'm3': 'آذار',
      'm4': 'نيسان',
      'm5': 'أيار',
      'm6': 'حزيران',
      'm7': 'تموز',
      'm8': 'آب',
      'm9': 'أيلول',
      'm10': 'تشرين الأول',
      'm11': 'تشرين الثاني',
      'other': 'كانون الأول',
    });
    return '$_temp0';
  }

  @override
  String get consent => 'أوافق أن تحفظ نوينا بياناتي ورحلاتي لتقديم الخدمة.';

  @override
  String get whatWeKeep => 'ماذا نحفظ ولماذا';

  @override
  String get keepNumber => 'رقمك';

  @override
  String get keepNumberFor => 'للدخول';

  @override
  String get keepName => 'اسمك الأول';

  @override
  String get keepNameFor => 'يراه الكابتن';

  @override
  String get keepLastNameFor => 'للتذاكر والحجوزات';

  @override
  String get keepGender => 'رجل أو امرأة';

  @override
  String get keepGenderFor => 'مقاعد البولمان';

  @override
  String get keepBirthDate => 'تاريخ الميلاد';

  @override
  String get keepBirthDateFor => 'السفر، اختياري';

  @override
  String get keepRides => 'رحلاتك';

  @override
  String get keepRidesFor => 'وصولاتك والشكاوى';

  @override
  String get weDoNotSell => 'لا نبيع بياناتك.';

  @override
  String get begin => 'ابدأ';

  @override
  String get firstNameFirst => 'اكتب اسمك الأول';

  @override
  String get lastNameFirst => 'اكتب كنيتك';

  @override
  String get genderFirst => 'اختر رجل أو امرأة';

  @override
  String get consentFirst => 'وافق أولًا لنكمل';

  @override
  String hello(String name) {
    return 'أهلًا يا $name';
  }

  @override
  String helloCaptain(String name) {
    return 'أهلًا كابتن $name';
  }

  @override
  String get myAccount => 'حسابي';

  @override
  String get soonOrders => 'من هنا تطلب سيارتك قريبًا.';

  @override
  String get soonOrdersCaptain => 'هنا تصلك الطلبات قريبًا.';

  @override
  String get signOut => 'تسجيل الخروج';

  @override
  String get signOutQuestion => 'تسجّل الخروج؟';

  @override
  String get signOutWhat => 'تبقى رحلاتك محفوظة. ترجع إليها برقمك ورمز جديد.';

  @override
  String get signOutWhatCaptain => 'لا تصلك طلبات على هذا الهاتف حتى تدخل من جديد. رحلاتك تبقى محفوظة.';

  @override
  String get stayHere => 'أبقى هنا';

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
