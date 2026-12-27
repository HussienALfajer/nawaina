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
  String get keepPhotoFor => 'لحسابك، اختيارية';

  @override
  String get keepPlaces => 'أماكنك المحفوظة';

  @override
  String get keepPlacesFor => 'لتطلب إليها بلمسة';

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

  @override
  String get map => 'الخريطة';

  @override
  String get mapWithPin => 'الخريطة، والدبوس في وسطها. تستطيع أيضًا أن تبحث عن المكان بالاسم.';

  @override
  String get tabHome => 'الرئيسية';

  @override
  String get tabRides => 'رحلاتي';

  @override
  String get tabHelp => 'المساعدة';

  @override
  String whereTo(String name) {
    return 'إلى أين يا $name؟';
  }

  @override
  String get whereToShort => 'إلى أين؟';

  @override
  String get findPlace => 'ابحث عن مكان أو معلم';

  @override
  String get findExample => 'مشفى، سوق، جامع';

  @override
  String get homePlace => 'البيت';

  @override
  String get workPlace => 'العمل';

  @override
  String get onTheMap => 'على الخريطة';

  @override
  String get nearestToYou => 'الأقرب إليك';

  @override
  String get cityPlaces => 'أماكن في المدينة';

  @override
  String get noLocation => 'الموقع مغلق، فلا نعرف مكانك.';

  @override
  String get locationRefused => 'لم تسمح لنوينا بالموقع، فلا نعرف مكانك.';

  @override
  String get turnOnLocation => 'شغّل الموقع';

  @override
  String get noLocationMeet => 'موقعك مغلق. شغّله لنعرف مكانك، أو حرّك الخريطة تحت الدبوس.';

  @override
  String wentThere(String day) {
    return 'ذهبت إليه $day';
  }

  @override
  String nearPlace(String name) {
    return 'قرب $name';
  }

  @override
  String get placeOnMap => 'مكان على الخريطة';

  @override
  String get yourPlace => 'مكانك الآن';

  @override
  String get setYourPlace => 'حدّد مكانك';

  @override
  String get change => 'غيّر';

  @override
  String changeThis(String what, String place) {
    return '$what: $place، غيّره';
  }

  @override
  String get kindHospitals => 'مشافٍ';

  @override
  String get kindMarkets => 'أسواق';

  @override
  String get kindMosques => 'جوامع';

  @override
  String get kindLandmarks => 'دوائر ومعالم';

  @override
  String get kindSchools => 'مدارس';

  @override
  String placesFound(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count مكان',
      many: '$count مكانًا',
      few: '$count أماكن',
      two: 'مكانان',
      one: 'مكان واحد',
    );
    return '$_temp0';
  }

  @override
  String get searchesHere => 'نبحث في الأماكن المحفوظة على هاتفك.';

  @override
  String notFound(String text) {
    return 'لم نجد «$text»';
  }

  @override
  String get notFoundWhat => 'جرّب اسم أقرب جامع أو دوار، أو حدّده على الخريطة.';

  @override
  String get noPlacesYet => 'لم تصل الأماكن إلى هاتفك بعد';

  @override
  String get noPlacesYetWhat => 'تصل وحدها حين يعود الإنترنت. والآن حدّد وجهتك على الخريطة.';

  @override
  String get setOnMap => 'حدّد على الخريطة';

  @override
  String get setOnMapWhy => 'إن لم تجد المكان بالاسم';

  @override
  String get movePin => 'حرّك الخريطة تحت الدبوس';

  @override
  String get myDestination => 'هنا وجهتي';

  @override
  String awayFromYou(String far) {
    return '$far منك';
  }

  @override
  String get meetWhere => 'أين يلتقيك الكابتن؟';

  @override
  String get meetHere => 'يلتقيني هنا';

  @override
  String get whereIsHome => 'أين البيت؟';

  @override
  String get whereIsWork => 'أين العمل؟';

  @override
  String get whereIsPlace => 'أين المكان؟';

  @override
  String get here => 'هنا';

  @override
  String get placeName => 'اسم المكان';

  @override
  String get placeNameExample => 'بيت أهلي';

  @override
  String get placeNameFirst => 'اكتب اسم المكان';

  @override
  String kilometres(String count) {
    return '$count كم';
  }

  @override
  String metres(String count) {
    return '$count متر';
  }

  @override
  String minutes(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count دقيقة',
      many: '$count دقيقة',
      few: '$count دقائق',
      two: 'دقيقتين',
      one: 'دقيقة واحدة',
    );
    return '$_temp0';
  }

  @override
  String farAndLong(String far, String minutes) {
    return '$far، نحو $minutes';
  }

  @override
  String get carKind => 'نوع السيارة';

  @override
  String get taxi => 'تكسي أصفر';

  @override
  String get privateCar => 'سيارة خاصة';

  @override
  String get taxiWhat => 'تعرفه من لونه';

  @override
  String get privateWhat => 'نريك لونها ولوحتها';

  @override
  String get noteForCaptain => 'ملاحظة للكابتن';

  @override
  String get cashFinal => 'نقدًا، سعر نهائي';

  @override
  String get cashToCaptain => 'نقدًا للكابتن';

  @override
  String get whatShouldHeKnow => 'ماذا يجب أن يعرف؟';

  @override
  String get noteDoor => 'أنا عند الباب الخلفي';

  @override
  String get noteThings => 'معي أغراض كثيرة';

  @override
  String get noteElder => 'معي كبير في السن';

  @override
  String get done => 'تمام';

  @override
  String get pullToOrder => 'اسحب لتطلب';

  @override
  String get sendingOrder => 'نرسل طلبك';

  @override
  String get countingPrice => 'نحسب السعر';

  @override
  String get waitingForPrice => 'ننتظر السعر';

  @override
  String get chooseNearer => 'اختر وجهة أقرب';

  @override
  String get ordersStand => 'الطلبات متوقفة';

  @override
  String get noPrice => 'لم نحسب السعر. لا نطلب لك سيارة قبل أن تراه.';

  @override
  String get outsideArea => 'هذا المكان خارج منطقتنا الآن. نوصل داخل أعزاز وقراها.';

  @override
  String get changeDestination => 'غيّر الوجهة';

  @override
  String get changeStart => 'غيّر مكان الالتقاء';

  @override
  String get tooNear => 'وجهتك هي مكانك نفسه. اختر وجهة أخرى.';

  @override
  String get priceChanged => 'تغيّر السعر. راجعه ثم اسحب من جديد.';

  @override
  String stoppedButRide(String reason) {
    String _temp0 = intl.Intl.selectLogic(reason, {
      'repair': 'نصلح عطلًا عندنا',
      'roads_unsafe': 'الطرق غير آمنة الآن',
      'storm': 'العاصفة شديدة',
      'other': 'نعود قريبًا',
    });
    return 'أوقفنا الطلبات مؤقتًا: $_temp0. رحلتك الجارية مستمرة.';
  }

  @override
  String stopped(String reason) {
    String _temp0 = intl.Intl.selectLogic(reason, {
      'repair': 'نصلح عطلًا عندنا',
      'roads_unsafe': 'الطرق غير آمنة الآن',
      'storm': 'العاصفة شديدة',
      'other': 'نعود قريبًا',
    });
    return 'أوقفنا الطلبات مؤقتًا: $_temp0. جرّب لاحقًا.';
  }

  @override
  String get findingYou => 'نحدّد مكانك';

  @override
  String pricesRise(String day, String time) {
    return 'تتغيّر الأسعار يوم $day الساعة $time. السعر الذي تراه قبل الطلب هو ما تدفعه.';
  }

  @override
  String get netStrip => 'بلا إنترنت. نعيد المحاولة وحدنا.';

  @override
  String askingNearest(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'نسأل أقرب $count كابتنًا إليك',
      few: 'نسأل أقرب $count كباتن إليك',
      two: 'نسأل أقرب كابتنين إليك',
      one: 'نسأل أقرب كابتن إليك',
    );
    return '$_temp0';
  }

  @override
  String get askingFurther => 'نسأل كباتن أبعد قليلًا';

  @override
  String get answerSoon => 'نخبرك خلال دقيقة ونصف على الأكثر.';

  @override
  String get orderOnItsWay => 'نرسل طلبك. نعيد المحاولة وحدنا.';

  @override
  String get orderOffline => 'نرسل طلبك وحدنا حين يعود الإنترنت. لا تطلب مرة ثانية.';

  @override
  String get givingUpOffline => 'سجّلنا الإلغاء على هاتفك، ويصل حين يعود الإنترنت.';

  @override
  String get doNotKnowOrder => 'لا نعرف هل وصل طلبك. نتأكد حين يعود الإنترنت.';

  @override
  String get goOnTrying => 'أكمل المحاولة';

  @override
  String get cancelOrder => 'ألغِ الطلب';

  @override
  String get searchingOffline => 'وصلنا طلبك ونبحث لك. لا يصل الإلغاء حتى يعود الإنترنت.';

  @override
  String get cancelOrderQuestion => 'تلغي الطلب؟';

  @override
  String get cancelOrderWhat => 'ما زلنا نبحث لك، ولم يقبل أحد بعد. الإلغاء مجاني.';

  @override
  String get yesCancelOrder => 'نعم، ألغِ الطلب';

  @override
  String get goOnSearching => 'أكمل البحث';

  @override
  String withdrew(String name) {
    return 'اعتذر $name. نبحث لك عن كابتن آخر بالسعر نفسه.';
  }

  @override
  String get withdrewNoName => 'اعتذر الكابتن. نبحث لك عن كابتن آخر بالسعر نفسه.';

  @override
  String get rideAlready => 'عندك رحلة جارية. هذه هي.';

  @override
  String arrivesIn(String minutes) {
    return 'يصل خلال $minutes';
  }

  @override
  String get comesSoon => 'الكابتن في الطريق إليك';

  @override
  String meetsYou(String place) {
    return 'يلتقيك عند $place';
  }

  @override
  String get meetsYouPin => 'يلتقيك عند المكان الذي حدّدته';

  @override
  String get captainHere => 'وصل الكابتن';

  @override
  String get lookForPlate => 'ابحث عن اللوحة، ثم قل له الرمز.';

  @override
  String youArriveIn(String minutes) {
    return 'تصل خلال $minutes';
  }

  @override
  String get onTheWay => 'أنت في الطريق';

  @override
  String toPlace(String place) {
    return 'إلى $place';
  }

  @override
  String positionAgo(String minutes) {
    return 'هذا مكان السيارة قبل $minutes.';
  }

  @override
  String get positionUnknown => 'لا نعرف مكان السيارة الآن.';

  @override
  String get stillComing => 'الكابتن ما زال قادمًا.';

  @override
  String get rideGoesOn => 'رحلتك مستمرة.';

  @override
  String get codeWorksOffline => 'الكابتن عندك. الرمز محفوظ على هاتفك ويعمل.';

  @override
  String get plate => 'رقم اللوحة';

  @override
  String carWords(String type, String model, String colour) {
    return '$type، $model، $colour';
  }

  @override
  String get lockedPrice => 'السعر المقفل';

  @override
  String inCash(String amount) {
    return '$amount، نقدًا';
  }

  @override
  String get startCode => 'رمز البدء';

  @override
  String get startCodeWhat => 'قله للكابتن بعد أن تركب';

  @override
  String startCodeSaid(String digits) {
    return 'رمز البدء $digits. قله للكابتن بعد أن تركب';
  }

  @override
  String get cancelRide => 'ألغِ الرحلة';

  @override
  String get cancelRideQuestion => 'تلغي الرحلة؟';

  @override
  String cancelRideWhat(String name, String minutes) {
    return '$name في الطريق إليك ويصل خلال $minutes. الإلغاء مجاني.';
  }

  @override
  String cancelRideThere(String name) {
    return '$name في الطريق إليك. الإلغاء مجاني.';
  }

  @override
  String cancelRideHere(String name) {
    return '$name ينتظرك عند مكان الالتقاء. الإلغاء مجاني.';
  }

  @override
  String get cancelDoesNotArrive => 'لا يصل الإلغاء الآن، والكابتن ما زال في الطريق.';

  @override
  String get cancelDoesNotArriveCall =>
      'لا يصل الإلغاء الآن، والكابتن ما زال في الطريق. إن استعجلت فاتصل بنا.';

  @override
  String get yesCancelRide => 'نعم، ألغِ الرحلة';

  @override
  String get noIWait => 'لا، أنتظره';

  @override
  String get wrongCodeTyped => 'كتب الكابتن رمزًا غير صحيح. هل أنت في سيارته؟';

  @override
  String get yesInHisCar => 'نعم، أنا معه';

  @override
  String get notInHisCar => 'لا، لست معه';

  @override
  String get wrongRideKept => 'سجّلنا أنك لم تكن في سيارته. نراجع الرحلة.';

  @override
  String get whereNow => 'إلى أين الآن؟';

  @override
  String get newDestination => 'وجهتك الجديدة';

  @override
  String get newDestinationExample => 'سوق، مشفى، دوار';

  @override
  String insteadOf(String amount) {
    return 'بدل $amount. يشمل الطريق الذي قطعته والباقي.';
  }

  @override
  String agreeTo(String amount) {
    return 'موافق على $amount';
  }

  @override
  String get keepDestination => 'أبقِ وجهتي';

  @override
  String destinationChanged(String place, String amount) {
    return 'تغيّرت الوجهة إلى $place، والسعر $amount.';
  }

  @override
  String get captainUnreachable => 'لا يصل الخبر إلى الكابتن الآن. جرّب بعد قليل.';

  @override
  String get sloganStart => 'نوينا…';

  @override
  String get sloganEnd => 'ووصلنا';

  @override
  String get price => 'السعر';

  @override
  String get captainReceived => 'استلم الكابتن';

  @override
  String get rideNumber => 'رحلة رقم';

  @override
  String get theCaptain => 'الكابتن';

  @override
  String get timeOfRide => 'الوقت';

  @override
  String fromTo(String from, String to) {
    return '$from إلى $to';
  }

  @override
  String get receiptOffline => 'لا إنترنت الآن. هذا وصلك المحفوظ على هاتفك.';

  @override
  String get otherAmount => 'كتب الكابتن مبلغًا مختلفًا عن السعر.';

  @override
  String get otherAmountCall => 'ليس صحيحًا؟ اتصل بنا';

  @override
  String get stoppedBefore => 'توقفت الرحلة قبل الوجهة';

  @override
  String get why => 'السبب';

  @override
  String get youWantedOut => 'طلبت النزول هنا';

  @override
  String get carBroke => 'تعطلت السيارة';

  @override
  String get drivenPrice => 'سعر الطريق المقطوع';

  @override
  String get saidYouWantedOut => 'قال الكابتن إنك طلبت النزول هنا. تدفع سعر الطريق المقطوع فقط.';

  @override
  String get notTrue => 'هذا غير صحيح';

  @override
  String get objectionKept => 'سجّلنا اعتراضك مع مكان التوقف ووقته. نراجعه ونتصل بك.';

  @override
  String get noCar => 'لا توجد سيارة الآن';

  @override
  String get noCarWhat => 'سألنا كل الكباتن القريبين ولم يقبل أحد. لم تُسجّل عليك أي أجرة.';

  @override
  String get tryAgain => 'حاول مرة ثانية';

  @override
  String get tryPrivate => 'جرّب سيارة خاصة';

  @override
  String get callToOrder => 'اتصل بنا لنطلب لك';

  @override
  String get callUs => 'اتصل بنا';

  @override
  String get noShow => 'انتظرك الكابتن ثم ذهب';

  @override
  String noShowWhat(String minutes) {
    return 'انتظر $minutes عند مكان الالتقاء. لا تدفع شيئًا.';
  }

  @override
  String get orderNew => 'اطلب من جديد';

  @override
  String get rideStopped => 'أوقفنا الرحلة، ولا تدفع شيئًا';

  @override
  String get rideStoppedWhat => 'سجّلنا ما حدث لنراجعه مع الكابتن.';

  @override
  String get rideCancelled => 'ألغيت الرحلة، ولا تدفع شيئًا';

  @override
  String get rideCancelledWhat => 'لم تُسجّل عليك أي أجرة.';

  @override
  String get brokenCar => 'توقفت الرحلة، ولا تدفع شيئًا';

  @override
  String get brokenCarWhat => 'أخبرنا الكابتن أن السيارة تعطلت. نعتذر منك.';

  @override
  String get orderFromHere => 'اطلب سيارة من هنا';

  @override
  String get notNeeded => 'لا أحتاج';

  @override
  String get lookingForCaptain => 'نبحث لك عن كابتن';

  @override
  String nameArrivesIn(String name, String minutes) {
    return '$name يصل خلال $minutes';
  }

  @override
  String nameOnTheWay(String name) {
    return '$name في الطريق إليك';
  }

  @override
  String nameWaits(String name, String plate) {
    return '$name ينتظرك، $plate';
  }

  @override
  String onTheWayAbout(String minutes) {
    return 'في الطريق، نحو $minutes';
  }

  @override
  String get backToRide => 'ارجع إلى رحلتك';

  @override
  String get noRides => 'لا رحلات بعد';

  @override
  String get noRidesWhat => 'كل رحلة تكملها تجدها هنا مع وصلها.';

  @override
  String get firstRide => 'اطلب أول رحلة';

  @override
  String get ridesOffline => 'هذه رحلاتك المحفوظة على هاتفك.';

  @override
  String get ridesFailed => 'لم تصل رحلاتك.';

  @override
  String get olderRides => 'الأقدم';

  @override
  String cancelledRide(String when) {
    return '$when، ملغاة';
  }

  @override
  String stoppedRide(String when) {
    return '$when، لم تكتمل';
  }

  @override
  String rideOnNow(String when) {
    return '$when، جارية الآن';
  }

  @override
  String rideOf(String when) {
    return 'رحلة $when';
  }

  @override
  String get today => 'اليوم';

  @override
  String get yesterday => 'أمس';

  @override
  String dayAndTime(String day, String time) {
    return '$day $time';
  }

  @override
  String weekday(String day) {
    String _temp0 = intl.Intl.selectLogic(day, {
      'd1': 'الاثنين',
      'd2': 'الثلاثاء',
      'd3': 'الأربعاء',
      'd4': 'الخميس',
      'd5': 'الجمعة',
      'd6': 'السبت',
      'd7': 'الأحد',
      'other': '',
    });
    return '$_temp0';
  }

  @override
  String get orderAgain => 'اطلبها مرة ثانية';

  @override
  String get youCancelled => 'ألغيتها أنت، بلا أجرة.';

  @override
  String get captainCancelled => 'أوقفها الكابتن، بلا أجرة.';

  @override
  String get nobodyAccepted => 'لم يقبلها أحد، بلا أجرة.';

  @override
  String get captainLeft => 'انتظرك الكابتن ثم ذهب، بلا أجرة.';

  @override
  String receivedCash(String amount) {
    return '$amount نقدًا';
  }

  @override
  String get howCanWeHelp => 'كيف نساعدك؟';

  @override
  String lastRide(String when) {
    return 'رحلتك الأخيرة، $when';
  }

  @override
  String get openItsReceipt => 'افتح وصلها';

  @override
  String get questions => 'أسئلة متكررة';

  @override
  String get howPrice => 'كيف يُحسب السعر؟';

  @override
  String get howPriceAnswer =>
      'فتح، ثم سعر للكيلومتر وللدقيقة. تراه قبل الطلب ولا يتغيّر بسبب الزحام أو طريق أطول.';

  @override
  String get whenPrice => 'متى يتغيّر السعر؟';

  @override
  String get whenPriceAnswer =>
      'فقط إن غيّرت الوجهة في الطريق. ترى السعر الجديد وتوافق عليه قبل أن يتغيّر شيء.';

  @override
  String get whatCode => 'ما رمز البدء؟';

  @override
  String get whatCodeAnswer => 'أربعة أرقام تقولها للكابتن بعد أن تركب، لتتأكدا أنكما في الرحلة الصحيحة.';

  @override
  String get howPay => 'كيف أدفع؟';

  @override
  String get howPayAnswer => 'نقدًا للكابتن عند الوصول. تجد المبلغ على وصلك.';

  @override
  String get open => 'مفتوح';

  @override
  String get shut => 'مغلق';

  @override
  String get myPlaces => 'أماكني';

  @override
  String get homeAndWork => 'البيت والعمل';

  @override
  String get myRidesReceipts => 'رحلاتي ووصولاتها';

  @override
  String get theApp => 'التطبيق';

  @override
  String get nightLook => 'الوضع الليلي';

  @override
  String get aboutApp => 'حول التطبيق';

  @override
  String get myDetails => 'بياناتي';

  @override
  String get addPhoto => 'أضف صورة';

  @override
  String get changePhoto => 'غيّر الصورة';

  @override
  String get yourPhoto => 'صورتك';

  @override
  String get photoWhy => 'تظهر في حسابك أنت. اختيارية، وتحذفها متى شئت.';

  @override
  String get takePhoto => 'التقط صورة';

  @override
  String get fromPhotos => 'اختر من الصور';

  @override
  String get deletePhoto => 'احذف الصورة';

  @override
  String get photoFailed => 'لم نستطع قراءة هذه الصورة. اختر صورة أخرى.';

  @override
  String get cameraShut => 'لم يفتح الهاتف الكاميرا أو الصور. اسمح لنوينا بها من إعدادات الهاتف.';

  @override
  String get numberOfSignIn => 'رقم الدخول. تغييره يحتاج رمزًا جديدًا';

  @override
  String get forSeats => 'لترتيب مقاعد البولمان';

  @override
  String get forTravel => 'للسفر والعمرة';

  @override
  String get addBirthDate => 'أضف تاريخ ميلادك';

  @override
  String get save => 'احفظ';

  @override
  String get saved => 'حُفظت بياناتك.';

  @override
  String get changeNumberQuestion => 'تغيّر رقمك؟';

  @override
  String get changeNumberWhat => 'نرسل رمزًا إلى الرقم الجديد. تبقى رحلاتك وحسابك كما هي.';

  @override
  String get writeNewNumber => 'اكتب الرقم الجديد';

  @override
  String get newNumber => 'رقمك الجديد';

  @override
  String get newNumberWhat => 'نرسل إليه رمزًا لنتأكد أنه لك.';

  @override
  String get numberTaken => 'هذا الرقم لحساب آخر في نوينا. اكتب رقمًا غيره، أو اتصل بنا.';

  @override
  String get sameNumber => 'هذا رقمك الحالي';

  @override
  String numberChanged(String number) {
    return 'تغيّر رقمك إلى $number.';
  }

  @override
  String get notSetYet => 'لم تحدّده بعد';

  @override
  String get placesOffline => 'هذه أماكنك المحفوظة. تغييرها يحتاج إنترنت.';

  @override
  String get placesPrivate => 'يراها هاتفك وحسابك فقط. لا يراها الكابتن.';

  @override
  String get addPlace => 'أضف مكانًا';

  @override
  String get changePlace => 'غيّر المكان';

  @override
  String get deletePlace => 'احذف المكان';

  @override
  String get goThere => 'اذهب إليه';

  @override
  String get tooManyPlaces => 'حفظت كل ما يتسع له حسابك. احذف مكانًا لتضيف غيره.';

  @override
  String get slogan => 'نوينا… ووصلنا';

  @override
  String version(String number) {
    return 'الإصدار $number';
  }

  @override
  String get legal => 'قانوني';

  @override
  String get privacyAndData => 'خصوصيتك وبياناتك';

  @override
  String get madeWith => 'صنعناه بمساعدة';

  @override
  String get osm => 'مساهمو OpenStreetMap';

  @override
  String get icons => 'الأيقونات';

  @override
  String solar(String maker) {
    return 'Solar من $maker';
  }

  @override
  String get fontAndSoftware => 'الخط والبرامج';

  @override
  String get alexandriaAndMore => 'Alexandria وبرامج مفتوحة أخرى';

  @override
  String get licences => 'الرخص';

  @override
  String get licencesWhat => 'نص كل رخصة كما كتبه أصحابها.';
}
