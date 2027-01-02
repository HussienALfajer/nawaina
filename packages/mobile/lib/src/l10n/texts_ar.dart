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
  String get joinPapers => 'جهّز هذه الأوراق، ثم اكتب رقمك وصوّرها من هاتفك:';

  @override
  String get joinIdentity => 'هويتك ورخصة قيادتك';

  @override
  String get joinRecord => 'ورقة «لا حكم عليه» حديثة';

  @override
  String get joinCar => 'أوراق السيارة وتأمينها وصور لها';

  @override
  String get joinOwner => 'إن لم تكن باسمك: موافقة صاحبها وهويته';

  @override
  String get joinThen => 'نراجعها ونقابلك ونفحص السيارة، ثم نفتح حسابك.';

  @override
  String get writeMyNumber => 'أكتب رقمي';

  @override
  String get ratherCall => 'أفضّل أن أتصل';

  @override
  String get joiningClosed => 'لم نفتح باب الانضمام بعد. نراك قريبًا.';

  @override
  String get joining => 'انضم إلى نوينا';

  @override
  String get joiningWhat => 'هذا الرقم ليس لكابتن بعد. نفتح لك حسابًا في 4 خطوات:';

  @override
  String get stepPhotograph => 'تصوّر أوراقك من هنا';

  @override
  String get stepPhotographWhat => 'تكمل متى شئت، وما أرسلته يبقى محفوظًا';

  @override
  String get stepReview => 'نراجعها';

  @override
  String get stepReviewWhat => 'تجد الجواب هنا';

  @override
  String get stepMeet => 'نقابلك ونفحص السيارة';

  @override
  String get stepMeetWhat => 'وتوقّع الاتفاق في الموعد نفسه';

  @override
  String get stepBegin => 'تبدأ العمل';

  @override
  String get joiningAgrees => 'حين تبدأ الطلب، توافق أن تحفظ نوينا بياناتك وصور أوراقك لتراجع طلبك.';

  @override
  String get startJoining => 'ابدأ الطلب';

  @override
  String get wantHelp => 'أريد من يساعدني';

  @override
  String get officeHelps => 'نساعدك في المكتب';

  @override
  String get officeHelpsWhat =>
      'أحضر أوراقك وسيارتك، ونصوّرها نحن بدلًا عنك. وتتابع طلبك من هنا بالرقم نفسه.';

  @override
  String get officeOfNawaina => 'مكتب نوينا';

  @override
  String get aboutApplicant => 'عنك';

  @override
  String get whatIsYourName => 'ما اسمك؟';

  @override
  String get asOnTheIdentity => 'كما هو مكتوب في الهوية.';

  @override
  String get bothNamesFirst => 'اكتب اسمك وكنيتك';

  @override
  String get next => 'التالي';

  @override
  String get yourCar => 'سيارتك';

  @override
  String get whichCarDoYouDrive => 'بأي سيارة تعمل؟';

  @override
  String get yellowTaxi => 'تكسي أصفر';

  @override
  String get carModelAndYear => 'النوع وسنة الصنع';

  @override
  String get carModelExample => 'كيا ريو 2012';

  @override
  String get carColours => 'أبيض|أسود|فضي|رمادي|أحمر|أزرق';

  @override
  String get carYellow => 'أصفر';

  @override
  String get plateNumber => 'رقم اللوحة';

  @override
  String get plateExample => 'حلب 156640';

  @override
  String get isCarYours => 'هل السيارة باسمك؟';

  @override
  String get carIsMine => 'نعم، باسمي';

  @override
  String get carIsOthers => 'لا، لشخص آخر';

  @override
  String get carIsOthersWhat => 'نحتاج موافقته الموقّعة وصورة هويته';

  @override
  String get chooseCarFirst => 'اختر نوع السيارة';

  @override
  String get modelFirst => 'اكتب نوعها';

  @override
  String get colourFirst => 'اختر لونها';

  @override
  String get plateFirst => 'اكتب رقم اللوحة';

  @override
  String get yourPapers => 'أوراقك';

  @override
  String get papersOfCar => 'السيارة';

  @override
  String photographPapers(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'صوّر $count ورقة',
      many: 'صوّر $count ورقة',
      few: 'صوّر $count أوراق',
    );
    return '$_temp0';
  }

  @override
  String photographedOf(int done, int all) {
    return 'صوّرت $done من $all';
  }

  @override
  String get allPapersReady => 'كل الأوراق جاهزة';

  @override
  String papersKept(int days) {
    String _temp0 = intl.Intl.pluralLogic(
      days,
      locale: localeName,
      other: '$days يوم',
      many: '$days يومًا',
      few: '$days أيام',
      two: 'يومين',
      one: 'يومًا واحدًا',
    );
    return 'تستطيع أن تخرج وتكمل لاحقًا. ما أرسلته محفوظ، ونحذفه إن تركت الطلب $_temp0.';
  }

  @override
  String get papersKeptSent => 'تستطيع أن تخرج وتكمل لاحقًا. ما أرسلته محفوظ.';

  @override
  String get whoSeesPapers => 'لا يراها إلا من يراجع طلبك، ونكتب اسم كل من فتحها.';

  @override
  String get deleteApplication => 'احذف الطلب';

  @override
  String firstPaper(String paper) {
    return 'ابدأ: $paper';
  }

  @override
  String nextPaper(String paper) {
    return 'التالية: $paper';
  }

  @override
  String get sendItAgain => 'أرسلها مرة أخرى';

  @override
  String get sendApplication => 'أرسل الطلب';

  @override
  String get sendPapers => 'أرسل الأوراق';

  @override
  String get paperSending => 'نرسلها';

  @override
  String get paperArrived => 'وصلت';

  @override
  String get paperAccepted => 'قبلناها';

  @override
  String get paperWaits => 'محفوظة على هاتفك، تُرسل حين يعود الإنترنت';

  @override
  String get paperFailed => 'لم تصل، وهي محفوظة على هاتفك';

  @override
  String get paperToBring => 'تحضرها معك إلى المقابلة';

  @override
  String paperLacks(String part) {
    return 'ينقصها: $part';
  }

  @override
  String pictureNotTaken(String paper) {
    return '$paper: لم تُفتح الصورة عندنا. صوّرها مرة أخرى.';
  }

  @override
  String get paperIsHere => 'وصلت الصورة. تستطيع أن تبدلها قبل أن ترسل الطلب.';

  @override
  String get paperIsKept => 'الصورة محفوظة على هاتفك. تستطيع أن تبدلها قبل أن ترسل الطلب.';

  @override
  String get photographAgain => 'صوّرها من جديد';

  @override
  String get pictureIsGood => 'الصورة جيدة';

  @override
  String get portrait => 'صورتك الشخصية';

  @override
  String get portraitHint => 'يراها الزبون قبل أن يركب معك';

  @override
  String get portraitPart => 'وجهك، بلا نظارة شمسية';

  @override
  String get identityCard => 'الهوية';

  @override
  String get bothSides => 'الوجهان';

  @override
  String get identityFront => 'وجه الهوية';

  @override
  String get identityBack => 'ظهر الهوية';

  @override
  String get drivingLicence => 'رخصة القيادة';

  @override
  String get licenceFront => 'وجه الرخصة';

  @override
  String get licenceBack => 'ظهر الرخصة';

  @override
  String get criminalRecord => 'ورقة «لا حكم عليه»';

  @override
  String criminalRecordHint(int months) {
    String _temp0 = intl.Intl.pluralLogic(
      months,
      locale: localeName,
      other: 'صدرت خلال آخر $months شهر',
      many: 'صدرت خلال آخر $months شهرًا',
      few: 'صدرت خلال آخر $months أشهر',
      two: 'صدرت خلال آخر شهرين',
      one: 'صدرت خلال آخر شهر',
    );
    return '$_temp0';
  }

  @override
  String get wholePaper => 'الورقة كاملة';

  @override
  String get carPapers => 'أوراق السيارة';

  @override
  String get carPapersFront => 'الوجه الأول';

  @override
  String get carPapersBack => 'الوجه الثاني';

  @override
  String get insurance => 'تأمين السيارة';

  @override
  String get insuranceHint => 'سارٍ اليوم';

  @override
  String get carPhotos => 'صور السيارة';

  @override
  String get carPhotosHint => '4 صور';

  @override
  String get carFromFront => 'من الأمام، واللوحة ظاهرة';

  @override
  String get carFromBack => 'من الخلف';

  @override
  String get carFromSide => 'من الجانب';

  @override
  String get carInside => 'من الداخل';

  @override
  String get transportPermit => 'تصريح النقل بالتطبيق';

  @override
  String get transportPermitHint => 'للسيارة الخاصة فقط';

  @override
  String get ownerConsent => 'موافقة صاحب السيارة';

  @override
  String get ownerConsentHint => 'ورقة موقّعة، فيها اسمك ورقم اللوحة';

  @override
  String get ownerIdentityCard => 'هوية صاحب السيارة';

  @override
  String get beforeRecord => 'قبل أن تصوّرها';

  @override
  String get recordIsPrivate => 'هذه الورقة خاصة جدًا، والقانون يطلب موافقتك المكتوبة عليها وحدها.';

  @override
  String get recordWhy => 'لماذا نطلبها؟';

  @override
  String get recordWhyAnswer => 'لنطمئن الزبائن أن كل كابتن رُوجع.';

  @override
  String get recordWho => 'من يراها؟';

  @override
  String get recordWhoAnswer => 'من يراجع طلبك في نوينا فقط، ويُكتب اسمه حين يفتحها.';

  @override
  String get recordHowLong => 'إلى متى؟';

  @override
  String get recordHowLongAnswer => 'نحذف صورتها يوم نقرر في طلبك، ونحفظ أننا رأيناها وتاريخها.';

  @override
  String get recordConsent => 'أوافق أن تحفظ نوينا صورة هذه الورقة لهذا السبب فقط.';

  @override
  String get agreeFirst => 'وافق أولًا';

  @override
  String get agreeAndPhotograph => 'أوافق وأصوّرها';

  @override
  String get bringItInstead => 'لا، أحضرها معي إلى المقابلة';

  @override
  String get takePicture => 'صوّر';

  @override
  String get fromMyPictures => 'من صوري';

  @override
  String get isTextClear => 'هل تُقرأ كل الكتابة؟';

  @override
  String get isPictureClear => 'هل الصورة واضحة؟';

  @override
  String get unclearAsksAgain => 'إن لم تكن واضحة، نطلبها منك مرة أخرى.';

  @override
  String get tipDaylight => 'في ضوء النهار.';

  @override
  String get tipFace => 'انظر إلى الهاتف، والضوء أمامك.';

  @override
  String get tipPaper => 'ضعها على سطح داكن، داخل الإطار.';

  @override
  String get clearNext => 'واضحة، التالية';

  @override
  String get clearSend => 'واضحة، أرسلها';

  @override
  String get takeAgain => 'أعد التصوير';

  @override
  String pictureOf(int at, int all) {
    return 'الصورة $at من $all';
  }

  @override
  String get cameraLocked => 'الكاميرا مقفلة على نوينا';

  @override
  String get cameraLockedWhat => 'اسمح بها من إعدادات هاتفك، أو اختر صورة عندك.';

  @override
  String get openSettings => 'افتح الإعدادات';

  @override
  String get cameraBroken => 'لم تفتح الكاميرا';

  @override
  String get cameraBrokenWhat => 'أغلق أي تطبيق آخر يستعملها وجرّب مرة أخرى، أو اختر صورة عندك.';

  @override
  String get pictureUnreadable => 'لم نستطع فتح هذه الصورة. صوّرها، أو اختر صورة أخرى.';

  @override
  String get pictureNotKept => 'لم نستطع حفظ الصورة. تأكد أن في هاتفك مساحة، ثم جرّب مرة أخرى.';

  @override
  String get yourApplication => 'طلبك';

  @override
  String get needAnotherPicture => 'نحتاج صورة أخرى';

  @override
  String get needAnotherPictureWhat => 'الباقي وصل ومحفوظ.';

  @override
  String get waitForPapers => 'ننتظر أوراقك';

  @override
  String get waitForPapersWhat => 'يصوّرها المكتب عنك، أو صوّرها أنت من هنا.';

  @override
  String get weReview => 'نراجع أوراقك';

  @override
  String get weReviewWhat => 'تجد الجواب هنا، ونتصل بك إن احتجنا شيئًا.';

  @override
  String get weMeet => 'نلتقي بك';

  @override
  String get weMeetWhat => 'أحضر الأوراق الأصلية، وتعال بالسيارة.';

  @override
  String get weMeetWhatRecord => 'أحضر الأوراق الأصلية، ومعها ورقة «لا حكم عليه»، وتعال بالسيارة.';

  @override
  String get papersAccepted => 'أوراقك مقبولة';

  @override
  String get papersAcceptedWhat => 'نتصل بك لنتفق على موعد المقابلة.';

  @override
  String get oneStepLeft => 'بقيت خطوة عندنا';

  @override
  String get oneStepLeftWhat => 'نفتح حسابك بعد قليل.';

  @override
  String get recordLeft => 'بقيت ورقة «لا حكم عليه»';

  @override
  String get recordLeftWhat => 'أحضرها إلى المكتب لنفتح حسابك.';

  @override
  String get yourMeeting => 'موعدك';

  @override
  String atHour(String time) {
    return 'الساعة $time';
  }

  @override
  String beforeMeeting(String note) {
    return 'قبل الموعد: $note';
  }

  @override
  String papersLeft(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'بقيت $count ورقة',
      many: 'بقيت $count ورقة',
      few: 'بقيت $count أوراق',
      two: 'بقيت ورقتان',
      one: 'بقيت ورقة واحدة',
    );
    return '$_temp0';
  }

  @override
  String papersLeftPhotograph(String left) {
    return '$left، صوّرها';
  }

  @override
  String get allArrived => 'وصل كل شيء. لا حاجة أن تنتظر هنا.';

  @override
  String get pathArrived => 'وصل طلبك';

  @override
  String get pathPapers => 'الأوراق';

  @override
  String get pathPapersBring => 'بقيت ورقة تحضرها معك';

  @override
  String get pathPapersAccepted => 'قبلناها كلها';

  @override
  String get pathPapersPicture => 'ننتظر صورة منك';

  @override
  String get pathPapersReview => 'نراجعها الآن';

  @override
  String get pathMeet => 'المقابلة وفحص السيارة';

  @override
  String get pathMeetWhat => 'وتوقّع الاتفاق';

  @override
  String get withdrawApplication => 'اسحب الطلب';

  @override
  String get timeDoesNotFit => 'لا يناسبني الموعد';

  @override
  String get whenDoesItFit => 'متى يناسبك؟';

  @override
  String get whenDoesItFitWhat => 'اتصل بنا ونغيّر الموعد معك. الموعد الجديد يظهر هنا.';

  @override
  String get keepMeeting => 'أبقي الموعد';

  @override
  String get rejected => 'لم نقبل طلبك هذه المرة';

  @override
  String get reviewerWrote => 'كتب لك من راجعه';

  @override
  String rejectedWhat(int days) {
    String _temp0 = intl.Intl.pluralLogic(
      days,
      locale: localeName,
      other: '$days يوم',
      many: '$days يومًا',
      few: '$days أيام',
      two: 'يومين',
      one: 'يومًا واحدًا',
    );
    return 'إن أصلحت هذا، فقدّم من جديد. تبقى أوراقك المقبولة $_temp0 حتى لا تصوّرها مرة ثانية، ثم نحذفها. أما ورقة «لا حكم عليه» فحذفناها الآن.';
  }

  @override
  String get againAgrees => 'حين تقدّم من جديد، توافق أن تحفظ نوينا بياناتك وصور أوراقك لتراجع طلبك.';

  @override
  String get applyAgain => 'قدّم من جديد';

  @override
  String get deletePapersNow => 'احذف أوراقي الآن';

  @override
  String get deleteQuestion => 'تحذف الطلب؟';

  @override
  String get deleteQuestionWhat => 'نحذف كل الأوراق التي أرسلتها الآن. وتستطيع أن تبدأ من جديد في أي يوم.';

  @override
  String get deleteForGood => 'احذف الطلب وأوراقه';

  @override
  String get keepIt => 'لا، أبقِه';

  @override
  String get applicationOver => 'انتهى طلبك. حذفنا أوراقه، وتستطيع أن تبدأ من جديد في أي يوم.';

  @override
  String get signOutWhatApplicant => 'طلبك محفوظ عندنا. ترجع إليه برقمك ورمز جديد.';

  @override
  String get signOutDropsPictures =>
      'على هاتفك صور لم تصل إلينا بعد. إن خرجت الآن نحذفها، وتصوّرها مرة ثانية.';

  @override
  String get picturesWaitHere => 'ما تصوّره يبقى على هاتفك ونرسله وحدنا.';

  @override
  String get pageDidNotOpen => 'لم تفتح هذه الصفحة';

  @override
  String get pageDidNotOpenWhat => 'الخطأ عندنا وليس منك، وأوراقك محفوظة.';

  @override
  String get pageNeedsInternet => 'نحتاج الإنترنت لنفتحها أول مرة. أوراقك محفوظة.';

  @override
  String get changedMeanwhile => 'تغيّر طلبك قبل قليل. هذا حاله الآن.';

  @override
  String helloCaptainNow(String name) {
    return 'أهلًا بك كابتن $name';
  }

  @override
  String get accountIsReady => 'صار حسابك جاهزًا. تصلك الطلبات حين تضغط «ابدأ العمل».';

  @override
  String get letsBegin => 'هيا نبدأ';

  @override
  String get carIsBusy => 'سيارتك في العمل الآن';

  @override
  String carIsBusyWhat(String plate) {
    return 'كابتن آخر يعمل بالسيارة $plate. تبدأ أنت حين يخرج هو من العمل.';
  }

  @override
  String get carStillBusy => 'ما زال يعمل بها.';

  @override
  String get tryCarAgain => 'جرّب مرة أخرى';

  @override
  String get whoDrivesIt => 'لا أعرف من يعمل بها';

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
  String get signOut => 'تسجيل الخروج';

  @override
  String get signOutQuestion => 'تسجّل الخروج؟';

  @override
  String get signOutWhat => 'تبقى رحلاتك محفوظة. ترجع إليها برقمك ورمز جديد.';

  @override
  String get signOutWhatCaptain => 'لا تصلك طلبات على هذا الهاتف حتى تدخل من جديد. رحلاتك تبقى محفوظة.';

  @override
  String get signOutWaits =>
      'رحلتك الأخيرة ومبلغها ما زالا على هذا الهاتف فقط. نرسلهما تلقائيًا حين يعود الإنترنت، وبعدها تستطيع الخروج.';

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
  String get findExampleAleppo => 'مشفى، سوق، حلب';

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
  String get inAzaz => 'في أعزاز';

  @override
  String get kindAleppo => 'حلب';

  @override
  String get toAleppoWhole => 'إلى حلب، السعر للسيارة كلها';

  @override
  String farWholeCar(String far) {
    return '$far، للسيارة كلها';
  }

  @override
  String get houseInAleppo => 'باب بيت في حلب';

  @override
  String get houseInAleppoWhat => 'حدّده على الخريطة';

  @override
  String get fromAleppo => 'من حلب إلى أعزاز';

  @override
  String get fromAleppoWhat => 'نسأل أولًا عن كابتن قربك';

  @override
  String doorCount(String count) {
    String _temp0 = intl.Intl.selectLogic(count, {
      'd2': 'بابان',
      'd3': 'ثلاثة أبواب',
      'd4': 'أربعة أبواب',
      'd5': 'خمسة أبواب',
      'd6': 'ستة أبواب',
      'd7': 'سبعة أبواب',
      'other': 'ثمانية أبواب',
    });
    return '$_temp0';
  }

  @override
  String get whichDoor => 'أي باب؟';

  @override
  String whichDoorTo(String name) {
    return '$name مكان كبير. يأخذك الكابتن إلى الباب الذي تختاره.';
  }

  @override
  String whichDoorFrom(String name) {
    return '$name مكان كبير. يلتقيك الكابتن عند الباب الذي تختاره.';
  }

  @override
  String get mainDoorWhy => 'إن لم تكن متأكدًا، اختر هذا';

  @override
  String doorOf(String door, String place) {
    return '$door، $place';
  }

  @override
  String chooseDoorOf(String name) {
    return 'اختر بابًا من $name';
  }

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
  String get placeInAleppo => 'مكان في حلب';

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
  String get outsideBothAreas => 'هذا المكان خارج منطقتنا الآن. نوصل داخل أعزاز وقراها، وبينها وبين حلب.';

  @override
  String get otherKindOfRide => 'هذه رحلة ثانية. أنهِ هذه أولًا، ثم اطلبها.';

  @override
  String get askingNear => 'نسأل: هل يوجد كابتن قربك في حلب؟';

  @override
  String get nothingOrderedYet => 'لم نطلب شيئًا بعد.';

  @override
  String get priceWholeCar => 'السعر للسيارة كلها';

  @override
  String get nobodyNear => 'لا سيارة قربك في حلب الآن';

  @override
  String nobodyNearWhat(String type) {
    String _temp0 = intl.Intl.selectLogic(type, {
      'taxi': 'سألنا عن تكسي أصفر فقط. كباتننا يعملون من أعزاز. لم نرسل طلبك.',
      'other': 'سألنا عن سيارة خاصة فقط. كباتننا يعملون من أعزاز. لم نرسل طلبك.',
    });
    return '$_temp0';
  }

  @override
  String askForOtherCar(String type) {
    String _temp0 = intl.Intl.selectLogic(type, {'taxi': 'اسأل عن تكسي أصفر', 'other': 'اسأل عن سيارة خاصة'});
    return '$_temp0';
  }

  @override
  String doorGone(Object place) {
    return 'لم يعد الباب الذي اخترته على القائمة. اخترنا بدلًا منه: $place.';
  }

  @override
  String get callToLook => 'اتصل بنا لنبحث لك';

  @override
  String get askNearAgain => 'اسأل مرة ثانية';

  @override
  String get askedTooOften => 'سألت مرات كثيرة. انتظر دقيقة، ثم اسأل من جديد.';

  @override
  String askedTooOftenToday(Object when) {
    return 'سألت مرات كثيرة اليوم. تستطيع أن تسأل من جديد $when، أو اتصل بنا لنبحث لك.';
  }

  @override
  String get askingNeedsNet => 'لا نعرف هل يوجد كابتن قربك. نسأل وحدنا حين يعود الإنترنت.';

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
  String answerWithin(String time) {
    return 'نخبرك خلال $time على الأكثر.';
  }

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
  String get didYouWantOut =>
      'قال الكابتن إنك طلبت النزول هنا. هل هذا صحيح؟ إن لم تطلبه، نراجع الرحلة ونتصل بك.';

  @override
  String get skipQuestion => 'تخطّي السؤال';

  @override
  String get agreedPrice => 'السعر المتفق عليه';

  @override
  String get priceAfterStop => 'السعر بعد النزول';

  @override
  String get yesWantedOut => 'نعم، طلبت النزول';

  @override
  String get noNotWantedOut => 'لا، لم أطلب ذلك';

  @override
  String get wantedOutKept => 'شكرًا. سجّلنا جوابك.';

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
  String dateAndTime(String date, String time) {
    return '$date، الساعة $time';
  }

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
      'إن غيّرت الوجهة في الطريق، وترى السعر الجديد وتوافق عليه قبل أن يتغيّر شيء. ويزيد قليلًا إن انتظرك الكابتن طويلًا، كما تقرأ في «متى يزيد السعر؟» قبل الطلب.';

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

  @override
  String get tabWork => 'العمل';

  @override
  String get prepareTitle => 'جهّز هاتفك للعمل';

  @override
  String get prepareWhy => 'مرة واحدة فقط، حتى لا يفوتك طلب.';

  @override
  String get isPhoneReady => 'هاتفي جاهز؟';

  @override
  String get isPhoneReadyWhy => 'إن لم تصلك طلبات، فابدأ من هنا.';

  @override
  String get allowLocation => 'الموقع، دائمًا';

  @override
  String get allowLocationWhy => 'لنرسل إليك أقرب الطلبات والشاشة مطفأة';

  @override
  String get allowAlwaysHow => 'بقيت خطوة: اضغط «اسمح»، ثم اختر «السماح طوال الوقت» أو «دائمًا»، وارجع.';

  @override
  String get allowNotifications => 'الإشعارات';

  @override
  String get allowNotificationsWhy => 'ليرن هاتفك حين يصل طلب';

  @override
  String get allowBattery => 'العمل في الخلفية';

  @override
  String get allowBatteryWhy => 'بعض الهواتف توقف التطبيق لتوفير البطارية';

  @override
  String get allow => 'اسمح';

  @override
  String get phoneReady => 'هاتفي جاهز';

  @override
  String get allowBothFirst => 'اسمح بالموقع والإشعارات';

  @override
  String get allowLocationFirst => 'اسمح بالموقع أولًا';

  @override
  String get allowNotificationsFirst => 'اسمح بالإشعارات أولًا';

  @override
  String get batteryLater => 'إن لم تسمح بالعمل في الخلفية، فقد يوقف هاتفك التطبيق ولا يرن.';

  @override
  String get tryRing => 'جرّب صوت الطلب';

  @override
  String get ringTried => 'هكذا يرن هاتفك حين يصل طلب، حتى وهو مقفل.';

  @override
  String get offWork => 'أنت خارج العمل';

  @override
  String get offWorkWhat => 'لا تصلك طلبات، ولا نعرف مكانك.';

  @override
  String get locationOff => 'الموقع مغلق. بدونه لا نعرف أقرب الطلبات إليك.';

  @override
  String get startWork => 'ابدأ العمل';

  @override
  String get turnOnLocationFirst => 'شغّل الموقع أولًا';

  @override
  String get mayNotRing => 'قد لا يرن هاتفك. الإشعارات غير مسموحة.';

  @override
  String get mayStop => 'قد لا يرن هاتفك. الإشعارات مسموحة، لكن الهاتف قد يوقف التطبيق في الخلفية.';

  @override
  String get mayNotFind => 'قد لا يرن هاتفك والشاشة مطفأة. اسمح بالموقع دائمًا، لا أثناء الاستخدام فقط.';

  @override
  String get prepareIt => 'جهّز هاتفي';

  @override
  String get followedAtWork => 'أثناء العمل نعرف مكان سيارتك، حتى والشاشة مطفأة. ونتوقف حين توقف العمل.';

  @override
  String carAndColour(String model, String type) {
    return '$model، $type';
  }

  @override
  String plateIs(String plate) {
    return 'لوحة $plate';
  }

  @override
  String get atWork => 'في العمل';

  @override
  String get atWorkLong => 'أنت في العمل';

  @override
  String get ringsWhenOrder => 'يرن هاتفك حين يصل طلب.';

  @override
  String get sendsLastRide => 'نرسل رحلتك الأخيرة';

  @override
  String get placeUnknownNow => 'أنت خارج العمل، ولا نعرف مكانك.';

  @override
  String get unknownPlace => 'لا نعرف مكانك';

  @override
  String get locationOffAtWork => 'الموقع مغلق، فلا تصلك طلبات.';

  @override
  String get backToWorkAlone => 'لا تصلك طلبات حتى يعود الإنترنت. بعدها نعيدك إلى العمل تلقائيًا.';

  @override
  String get waitForNext => 'تنتظر الطلب التالي';

  @override
  String get findingPlace => 'نحدّد مكانك. بعدها تصلك الطلبات.';

  @override
  String get stopWork => 'أوقف العمل';

  @override
  String get receivedToday => 'استلمت اليوم';

  @override
  String get ridesToday => 'رحلاتك اليوم';

  @override
  String get offerTaken => 'أخذ الطلب كابتن آخر. هذا لا يؤثر عليك.';

  @override
  String get offerExpired => 'انتهى وقت الطلب. هذا لا يؤثر عليك.';

  @override
  String get offerCancelled => 'ألغى الزبون الطلب. هذا لا يؤثر عليك.';

  @override
  String get newOrder => 'طلب جديد';

  @override
  String get orderToAleppo => 'طلب إلى حلب';

  @override
  String get orderFromAleppo => 'طلب من حلب';

  @override
  String inCashShort(String currency) {
    return '$currency نقدًا';
  }

  @override
  String secondsLeft(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'بقيت $count ثانية',
      many: 'بقيت $count ثانية',
      few: 'بقيت $count ثوانٍ',
      two: 'بقيت ثانيتان',
      one: 'بقيت ثانية واحدة',
      zero: 'انتهى الوقت',
    );
    return '$_temp0';
  }

  @override
  String awayAndLong(String far, String minutes) {
    return 'يبعد عنك $far، $minutes';
  }

  @override
  String rideFar(String far, String minutes) {
    return 'رحلة $far، $minutes';
  }

  @override
  String ridesWithUs(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count رحلة معنا',
      many: '$count رحلة معنا',
      few: '$count رحلات معنا',
      two: 'رحلتان معنا',
      one: 'رحلة واحدة معنا',
      zero: 'أول رحلة معنا',
    );
    return '$_temp0';
  }

  @override
  String noteOfCustomer(String note) {
    return 'ملاحظة الزبون: $note';
  }

  @override
  String get acceptRide => 'أقبل الرحلة';

  @override
  String get checkingFirst => 'نتأكد أنك الأول';

  @override
  String get noThanks => 'لا، شكرًا';

  @override
  String get refusingIsFree => 'الرفض لا يؤثر عليك أبدًا.';

  @override
  String get acceptDidNotArrive => 'لم يصل قبولك. اضغط مرة أخرى قبل أن ينتهي الوقت.';

  @override
  String get someoneFirst => 'سبقك كابتن آخر';

  @override
  String get someoneFirstWhat => 'هذا لا يؤثر عليك. نعيدك إلى الانتظار تلقائيًا.';

  @override
  String newOrderFor(String order, String amount) {
    return '$order، $amount نقدًا';
  }

  @override
  String orderFrom(String place, String far) {
    return 'من $place، يبعد $far';
  }

  @override
  String get pressToSee => 'اضغط لترى الطلب';

  @override
  String arriveAt(String time) {
    return 'تصل $time';
  }

  @override
  String nameWaitsAt(String place) {
    return 'ينتظرك عند $place';
  }

  @override
  String nameWaitsShort(String name) {
    return '$name ينتظرك';
  }

  @override
  String nameWaitsMinutes(String name, String minutes) {
    return '$name ينتظرك، $minutes';
  }

  @override
  String meetsAt(String place) {
    return 'عند $place';
  }

  @override
  String get iArrived => 'وصلت';

  @override
  String get comeCloser => 'اقترب من المكان أولًا';

  @override
  String get cannotReach => 'لا أستطيع الوصول';

  @override
  String get cannotReachQuestion => 'لماذا لا تستطيع الوصول؟';

  @override
  String withdrawOffline(String name) {
    return 'لا يصل اعتذارك الآن، و$name ما زال ينتظرك.';
  }

  @override
  String withdrawOfflineCall(String name) {
    return 'لا يصل اعتذارك الآن، و$name ما زال ينتظرك. إن استطعت فاتصل بنا.';
  }

  @override
  String get goOnDriving => 'أكمل الطريق';

  @override
  String get showWholeWay => 'أظهر الطريق كله';

  @override
  String get followMyCar => 'اتبع سيارتي';

  @override
  String askForCode(String name) {
    return 'اطلب الرمز من $name';
  }

  @override
  String get notBeforeHeSits => 'لا تبدأ حتى يركب.';

  @override
  String waitingSince(String time) {
    return 'تنتظره منذ $time';
  }

  @override
  String startCodeDigits(int count) {
    return 'رمز البدء، كتبت $count من 4';
  }

  @override
  String notThisCode(String name, int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'بقيت $count محاولة',
      many: 'بقيت $count محاولة',
      few: 'بقيت $count محاولات',
      two: 'بقيت محاولتان',
      one: 'بقيت محاولة واحدة',
    );
    return 'ليس هذا الرمز. تأكد أنه $name. $_temp0.';
  }

  @override
  String get startCodeDead => 'توقف الرمز بعد 5 محاولات. يظهر الآن رمز جديد عند الزبون.';

  @override
  String get typeAndGo => 'اكتب الرمز وانطلق. نتأكد منه حين يعود الإنترنت.';

  @override
  String leftToWait(String time) {
    return 'بقي $time';
  }

  @override
  String get nobodyCameGo => 'لم يأتِ، أذهب';

  @override
  String get iWait => 'أنتظر';

  @override
  String rideTo(String place) {
    return 'الرحلة إلى $place';
  }

  @override
  String withAndPrice(String name, String amount) {
    return 'مع $name، $amount نقدًا';
  }

  @override
  String codeWasWrong(String name) {
    return 'الرمز الذي كتبته غير صحيح. قف في مكان آمن. سألنا $name إن كان معك.';
  }

  @override
  String get codeCheckedLater => 'نتأكد من الرمز حين يعود الإنترنت. أكمل الرحلة.';

  @override
  String nameChangedDestination(String name) {
    return 'غيّر $name الوجهة';
  }

  @override
  String newPrice(String amount) {
    return 'السعر الجديد $amount';
  }

  @override
  String get weArrived => 'وصلنا';

  @override
  String get endsAtArrival => 'اقترب من الوجهة أولًا';

  @override
  String get stoppedEarly => 'توقفنا قبل الوجهة';

  @override
  String get whyStopped => 'لماذا توقفتم؟';

  @override
  String get wantsOut => 'الزبون يريد النزول هنا';

  @override
  String get wantsOutWhat => 'يدفع سعر الطريق المقطوع، ونسأله إن كان هذا صحيحًا';

  @override
  String get carBrokeHere => 'تعطلت السيارة أو لا أستطيع الإكمال';

  @override
  String get carBrokeHereWhat => 'لا يدفع الزبون شيئًا';

  @override
  String get customerSeesWhy => 'يرى الزبون السبب الذي تختاره.';

  @override
  String get goOnRiding => 'أكمل الرحلة';

  @override
  String receiveFrom(String name) {
    return 'استلم من $name';
  }

  @override
  String get poundsCash => 'ليرة سورية، نقدًا';

  @override
  String get notThereYet => 'لم نصل بعد، أعد الطريق';

  @override
  String get gotOutEarly => 'نزل الزبون قبل الوجهة. هذا سعر الطريق المقطوع.';

  @override
  String get keptOnPhone => 'نحفظها على هاتفك ونرسلها تلقائيًا.';

  @override
  String iReceived(String amount) {
    return 'استلمت $amount';
  }

  @override
  String get iReceivedOther => 'استلمت مبلغًا آخر';

  @override
  String get howMuch => 'كم استلمت؟';

  @override
  String farAbovePrice(String amount) {
    return 'هذا أكثر بكثير من السعر $amount. هل كتبته صحيحًا؟';
  }

  @override
  String lockedPriceIs(String amount) {
    return 'السعر المقفل $amount';
  }

  @override
  String belowPrice(String amount) {
    return 'أقل من السعر بـ $amount';
  }

  @override
  String abovePrice(String amount) {
    return 'أكثر من السعر بـ $amount';
  }

  @override
  String get samePrice => 'يساوي السعر المقفل';

  @override
  String get customerSeesAmount => 'يرى الزبون المبلغ على وصله كما تكتبه.';

  @override
  String recordAmount(String amount) {
    return 'سجّل $amount';
  }

  @override
  String get amountFirst => 'اكتب المبلغ أولًا';

  @override
  String amountTyped(String amount) {
    return 'المبلغ $amount';
  }

  @override
  String get rideDone => 'اكتملت الرحلة';

  @override
  String get received => 'استلمت';

  @override
  String get goOnWorking => 'أكمل العمل';

  @override
  String nameCancelled(String name) {
    return 'ألغى $name الرحلة';
  }

  @override
  String get nameCancelledWhat => 'لا تكمل الطريق إليه. هذا لا يؤثر عليك.';

  @override
  String get nameCancelledBefore =>
      'كان الإلغاء قبل أن يصلنا ما سجّلته بلا إنترنت. وصلنا الآن كل شيء، والمبلغ أيضًا، ونراجعه. هذا لا يؤثر عليك.';

  @override
  String codeWrongAtEnd(String name) {
    return 'الرمز الذي كتبته غير صحيح. سألنا $name إن كان معك.';
  }

  @override
  String saidNotInCar(String name) {
    return 'قال $name إنه لم يكن في سيارتك. نراجع ما حدث.';
  }

  @override
  String get weStoppedRide => 'أوقفنا هذه الرحلة';

  @override
  String weStoppedRideWhat(String name) {
    return 'قال $name إنه ليس في سيارتك. إن كان معك أحد فأنزله في مكان آمن. نراجع ما حدث.';
  }

  @override
  String weStoppedRideCall(String name) {
    return 'قال $name إنه ليس في سيارتك. إن كان معك أحد فأنزله في مكان آمن. نراجع ما حدث ونتصل بك.';
  }

  @override
  String get rideOver => 'انتهت الرحلة';

  @override
  String rideOverNoShow(String minutes, String name) {
    return 'انتظرت $minutes ولم يأتِ $name. سجّلنا أنك كنت هناك، ولا يؤثر هذا عليك.';
  }

  @override
  String get rideOverWhat => 'انتهت من دونك. هذا لا يؤثر عليك.';

  @override
  String get staySafe => 'سلامتك';

  @override
  String staySafeWhat(String name) {
    return 'أخبرنا $name أن السيارة تعطلت. لا يدفع شيئًا، ونطلب له سيارة أخرى إن أراد.';
  }

  @override
  String staySafeOffline(String name) {
    return 'نخبر $name حين يعود الإنترنت أن السيارة تعطلت. لا يدفع شيئًا.';
  }

  @override
  String get stopUntilFixed => 'أوقف العمل حتى أصلحها';

  @override
  String get carIsReady => 'السيارة جاهزة، أكمل العمل';

  @override
  String get stillHere => 'هل ما زلت هنا؟';

  @override
  String get stillHereWhat => 'فاتتك طلبات متتالية. لا يؤثر هذا عليك، لكن الزبون ينتظر.';

  @override
  String get yesHere => 'نعم، أنا هنا';

  @override
  String stillHereEnds(String time) {
    return 'إن لم تجب خلال $time، نوقف العمل بدلًا عنك.';
  }

  @override
  String get noRidesCaptain => 'كل رحلة تكملها تجدها هنا مع ما استلمته.';

  @override
  String get ridesKeptHere => 'هذه رحلاتك المحفوظة على هاتفك.';

  @override
  String countOfRides(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count رحلة',
      many: '$count رحلة',
      few: '$count رحلات',
      two: 'رحلتان',
      one: 'رحلة واحدة',
      zero: 'لا رحلات',
    );
    return '$_temp0';
  }

  @override
  String ridesAndSum(String rides, String amount) {
    return '$rides، $amount';
  }

  @override
  String timeAndName(String time, String name) {
    return '$time، $name';
  }

  @override
  String timeAndCancelled(String time) {
    return '$time، ألغاها الزبون';
  }

  @override
  String timeAndNoShow(String time) {
    return '$time، لم يأتِ الزبون';
  }

  @override
  String timeAndBroken(String time) {
    return '$time، توقفت السيارة';
  }

  @override
  String timeAndEnded(String time) {
    return '$time، لم تكتمل';
  }

  @override
  String get theCustomer => 'الزبون';

  @override
  String get cancelledByCustomer => 'ألغى الزبون هذه الرحلة. لا يؤثر هذا عليك.';

  @override
  String get endedNoShow => 'لم يأتِ الزبون. لا يؤثر هذا عليك.';

  @override
  String get endedBroken => 'تعطلت السيارة، ولم يدفع الزبون شيئًا.';

  @override
  String get endedOther => 'لم تكتمل هذه الرحلة.';

  @override
  String get noOrdersCome => 'لا تصلني طلبات';

  @override
  String get noOrdersComeWhat => 'نفحص هاتفك خطوة خطوة';

  @override
  String get questionsOfCaptains => 'أسئلة الكباتن';

  @override
  String get askRefuse => 'هل يضرني رفض طلب؟';

  @override
  String get askRefuseAnswer => 'لا. الرفض وانتهاء الوقت لا ينقصان شيئًا ولا يؤخران طلبك التالي.';

  @override
  String get askThree => 'لماذا تصل الطلبات إلى أكثر من كابتن؟';

  @override
  String get askThreeAnswer =>
      'نسأل الأقرب إلى الزبون في الوقت نفسه، وأول من يقبل يأخذ الرحلة. هكذا لا ينتظر الزبون.';

  @override
  String get askOffline => 'ماذا لو انقطع الإنترنت؟';

  @override
  String get askOfflineAnswer => 'أكمل رحلتك. الطريق محفوظ على هاتفك، والرمز والمبلغ يصلان إلينا حين يعود.';

  @override
  String get askTraffic => 'ماذا لو طال الطريق بسبب الزحام؟';

  @override
  String get askTrafficAnswer =>
      'السعر مقفل للطرفين. يتغيّر فقط إن غيّر الزبون وجهته، وترى السعر الجديد فورًا.';

  @override
  String get askUnpaid => 'ماذا لو لم يدفع الزبون؟';

  @override
  String get askUnpaidAnswer =>
      'اكتب المبلغ الذي استلمته فعلًا، ولو كان صفرًا، ثم اضغط «أخبر نوينا». نسأل الزبون، وإن صحّ ذلك نعيد لك عمولة الرحلة.';

  @override
  String get myCar => 'سيارتي';

  @override
  String get isPhoneReadyForWork => 'هاتفي جاهز للعمل؟';

  @override
  String get allReady => 'كل شيء جاهز';

  @override
  String get couldBeBetter => 'يوجد ما يمكن تحسينه';

  @override
  String get nightLookWhy => 'أريح لعينيك في القيادة ليلًا';

  @override
  String get loudRing => 'رنين الطلب العالي';

  @override
  String get loudRingWhy => 'بدونه يهتز الهاتف فقط';

  @override
  String get carModel => 'النوع';

  @override
  String get carColour => 'اللون';

  @override
  String get worksAs => 'تعمل كـ';

  @override
  String get carReviewed => 'يتأكد الزبون من اللوحة قبل أن يركب، لذلك نراجع أي تغيير أولًا.';

  @override
  String get loadingCar => 'نفتح بيانات سيارتك';

  @override
  String get carOffline => 'تظهر سيارتك هنا حين يعود الإنترنت.';

  @override
  String get netStripRide => 'أكمل رحلتك كالعادة.';

  @override
  String get wentBack => 'لم تُسجَّل هذه الخطوة. تابع من هنا.';

  @override
  String get retriesAlone => 'نعيد المحاولة وحدنا.';

  @override
  String get locationOffOnRide => 'الموقع مغلق. شغّله ليعرف الزبون أين أنت.';

  @override
  String get turnRight => 'يمينًا';

  @override
  String get turnLeft => 'يسارًا';

  @override
  String get turnSlightRight => 'يمينًا قليلًا';

  @override
  String get turnSlightLeft => 'يسارًا قليلًا';

  @override
  String get forkRight => 'يمينًا عند المفترق';

  @override
  String get forkLeft => 'يسارًا عند المفترق';

  @override
  String get uTurn => 'استدر للخلف';

  @override
  String get roundabout => 'عند الدوار';

  @override
  String roundaboutExit(String exit) {
    String _temp0 = intl.Intl.selectLogic(exit, {
      '1': 'عند الدوار، المخرج الأول',
      '2': 'عند الدوار، المخرج الثاني',
      '3': 'عند الدوار، المخرج الثالث',
      '4': 'عند الدوار، المخرج الرابع',
      '5': 'عند الدوار، المخرج الخامس',
      '6': 'عند الدوار، المخرج السادس',
      'other': 'عند الدوار، المخرج $exit',
    });
    return '$_temp0';
  }

  @override
  String turnNear(String turn, String place) {
    return '$turn، قرب $place';
  }

  @override
  String thenTurn(String turn) {
    return 'ثم $turn';
  }

  @override
  String get turnNow => 'الآن';

  @override
  String get inFrontOfYou => 'أمامك';

  @override
  String get onYourRight => 'على يمينك';

  @override
  String get onYourLeft => 'على يسارك';

  @override
  String personAt(String name, String place) {
    return '$name عند $place';
  }

  @override
  String get followTheLine => 'اتبع الخط على الخريطة';

  @override
  String get keepGoing => 'أكمل الطريق';

  @override
  String get weakPlace => 'إشارة الموقع ضعيفة';

  @override
  String get newWay => 'طريق جديد';

  @override
  String get newWayFromHere => 'عدّلناه من مكانك';

  @override
  String get newWayLookedFor => 'نبحث عنه من مكانك';

  @override
  String get backToSavedWay => 'ارجع إلى الطريق المحفوظ';

  @override
  String get wayVoice => 'صوت الطريق';

  @override
  String get voiceAll => 'كل التعليمات';

  @override
  String get voiceAllWhat => 'قبل المنعطف بمسافة، ثم عنده';

  @override
  String get voiceAtTurn => 'عند المنعطف فقط';

  @override
  String get voiceAtTurnWhat => 'لمن يعرف المدينة';

  @override
  String get voiceNone => 'بلا صوت';

  @override
  String get voiceNoneWhat => 'تبقى الإشارات على الشاشة';

  @override
  String get voiceHow => 'يعمل بلا إنترنت، ويخفض صوت الأغاني والمذياع حين يتكلم، ويسكت أثناء المكالمة.';

  @override
  String get voiceTry => 'جرّب الصوت';

  @override
  String get voiceTurnOn => 'شغّل صوت الطريق';

  @override
  String get voiceTurnOff => 'أسكت صوت الطريق';

  @override
  String endsIn(int days) {
    String _temp0 = intl.Intl.pluralLogic(
      days,
      locale: localeName,
      other: 'بعد $days يوم',
      many: 'بعد $days يومًا',
      few: 'بعد $days أيام',
      two: 'بعد يومين',
      one: 'غدًا',
      zero: 'اليوم',
    );
    return 'تنتهي $_temp0';
  }

  @override
  String endedBefore(int days) {
    String _temp0 = intl.Intl.pluralLogic(
      days,
      locale: localeName,
      other: 'قبل $days يوم',
      many: 'قبل $days يومًا',
      few: 'قبل $days أيام',
      two: 'قبل يومين',
      one: 'أمس',
    );
    return 'انتهت $_temp0';
  }

  @override
  String endsOn(String date) {
    return 'تنتهي في $date';
  }

  @override
  String paperWarns(String paper, String when) {
    return '$paper: $when.';
  }

  @override
  String paperEnded(String paper, String when) {
    return '$paper: $when. قد نوقف حسابك حتى تصل الجديدة.';
  }

  @override
  String newerArrived(String paper) {
    return 'وصلت الجديدة: $paper. نراجعها.';
  }

  @override
  String newerSending(String paper) {
    return '$paper: نرسل الجديدة.';
  }

  @override
  String newerWaits(String paper) {
    return '$paper: الجديدة محفوظة على هاتفك. نرسلها حين يعود الإنترنت.';
  }

  @override
  String newerFailed(String paper) {
    return '$paper: لم تصل الجديدة. هي محفوظة على هاتفك.';
  }

  @override
  String newerSentBack(String paper, String why) {
    return '$paper: نحتاج صورة أخرى. $why';
  }

  @override
  String get photographNewer => 'صوّر الجديدة';

  @override
  String photographNewerOf(String paper) {
    return 'صوّر الجديدة: $paper';
  }

  @override
  String get newerIsHere => 'وصلت';

  @override
  String newerIsHereWhat(String paper) {
    return 'نراجع $paper الجديدة، وتجد الجواب هنا.';
  }

  @override
  String get fine => 'تمام';

  @override
  String get backAtWork => 'عدت إلى العمل. شكرًا لصبرك.';

  @override
  String get newCarBusy => 'سيارتك الجديدة في العمل مع كابتن آخر، فأوقفنا عملك الآن. ابدأ حين يخرج هو.';

  @override
  String get suspended => 'حسابك موقوف';

  @override
  String get suspendedWhat => 'لا تصلك طلبات الآن. رحلاتك وحسابك مفتوحة لك.';

  @override
  String reasonSince(String when, String why) {
    return 'السبب، $when. $why';
  }

  @override
  String get youWrote => 'كتبت لنا';

  @override
  String get withPicture => 'معه صورة';

  @override
  String answeredBefore(String date, String time) {
    return 'يجيبك شخص من الفريق قبل $date، $time.';
  }

  @override
  String get answerIsLate => 'تأخرنا عليك، ونعتذر. وصل اعتراضك إلى مدير نوينا نفسه، وهو من يجيبك.';

  @override
  String get ourAnswer => 'جوابنا على اعتراضك';

  @override
  String newerThenBack(String paper) {
    return 'وصلت الجديدة من $paper. نراجعها ثم نعيدك إلى العمل.';
  }

  @override
  String newerIsGood(String paper) {
    return 'قبلنا الجديدة: $paper. بقي أن يقرر الفريق عودتك إلى العمل.';
  }

  @override
  String needAnotherBecause(String why) {
    return 'نحتاج صورة أخرى: $why';
  }

  @override
  String get appeal => 'أعترض';

  @override
  String get appealAgain => 'عندي شيء جديد أقوله';

  @override
  String get yourAppeal => 'اعتراضك';

  @override
  String get whySuspended => 'سبب الإيقاف';

  @override
  String get whatHappened => 'ماذا حدث من جهتك؟';

  @override
  String get writeAsYouSpeak => 'اكتب كما تتكلم';

  @override
  String get whatHappenedFirst => 'اكتب ما حدث أولًا';

  @override
  String get sendAppeal => 'أرسل الاعتراض';

  @override
  String get addPicture => 'أضف صورة';

  @override
  String get addPictureWhy => 'إن كان عندك ما يثبت كلامك';

  @override
  String get onePicture => 'صورة واحدة';

  @override
  String get pressToRemove => 'اضغط لتزيلها';

  @override
  String get clearAdd => 'واضحة، أضفها';

  @override
  String get whatShowsIt => 'ما يثبت كلامك';

  @override
  String get tipProof => 'محادثة أو ورقة أو مكان، كلها تنفع.';

  @override
  String get officeChanged => 'تغيّر شيء قبل قليل. هذا حاله الآن.';

  @override
  String get myPapers => 'وثائقي';

  @override
  String get myPapersWhat => 'نذكّرك قبل أن تنتهي وثيقة. ولا تظهر صورها على الهاتف حفاظًا عليك.';

  @override
  String get allValid => 'كلها سارية';

  @override
  String get reviewingNewer => 'نراجع الجديدة';

  @override
  String get newerReviewed => 'وصلت الجديدة، ونراجعها';

  @override
  String get paperOnPhone => 'الجديدة محفوظة على هاتفك';

  @override
  String get noPapersHere => 'ليس عندنا الآن وثيقة لك لها تاريخ انتهاء.';

  @override
  String get paperNotThere => 'ليست عندنا بعد';

  @override
  String paperEndsSoon(String paper) {
    return '$paper: تنتهي قريبًا';
  }

  @override
  String paperHasEnded(String paper) {
    return '$paper: انتهت';
  }

  @override
  String get paperEndsAt => 'تنتهي في';

  @override
  String get reviewedBy => 'راجعها';

  @override
  String get teamOfNawaina => 'فريق نوينا';

  @override
  String get newerIfYouHave => 'إن صارت عندك وثيقة أحدث، فأرسل صورتها. تعمل بالقديمة حتى نراجعها.';

  @override
  String get sendNewer => 'أرسل الجديدة';

  @override
  String get aboutMeTitle => 'بياناتي';

  @override
  String get wholeName => 'الاسم';

  @override
  String get signInNumber => 'رقم الدخول';

  @override
  String get customerSeesYou => 'يرى الزبون اسمك الأول وصورتك، فلا يتغيران إلا بعد مراجعتنا.';

  @override
  String get sendNewPortrait => 'أرسل صورة جديدة';

  @override
  String get portraitReviewed => 'نراجع صورتك الجديدة. يرى الزبون القديمة حتى نوافق.';

  @override
  String get portraitOnPhone => 'صورتك الجديدة محفوظة على هاتفك. نرسلها حين يعود الإنترنت.';

  @override
  String portraitSentBack(String why) {
    return 'نحتاج صورة أخرى لك. $why';
  }

  @override
  String get changedMyCar => 'غيّرت سيارتي';

  @override
  String get reviewingNewCar => 'نراجع سيارتك الجديدة';

  @override
  String reviewingNewCarWhat(String model, String plate) {
    return 'نراجع سيارتك الجديدة: $model، لوحة $plate. تعمل بهذه حتى نوافق ونفحص الجديدة في المكتب.';
  }

  @override
  String newCarAfterRide(String model, String plate) {
    return 'قبلنا سيارتك الجديدة: $model، لوحة $plate. تعمل بها بعد هذه الرحلة.';
  }

  @override
  String newCarRefused(String why) {
    return 'لم نقبل السيارة الجديدة. $why';
  }

  @override
  String get goOnWithCarPapers => 'أكمل أوراق السيارة الجديدة';

  @override
  String get newCar => 'السيارة الجديدة';

  @override
  String get newCarWhat => 'تعمل بسيارتك الحالية حتى نوافق ونفحص الجديدة.';

  @override
  String get papersOfNewCar => 'أوراق السيارة الجديدة';

  @override
  String forTheCar(String model, String plate) {
    return 'للسيارة $model، لوحة $plate.';
  }

  @override
  String get sendForReview => 'أرسلها للمراجعة';

  @override
  String get correctCar => 'صحّح بيانات السيارة';

  @override
  String get myBalance => 'رصيدي';

  @override
  String balanceIs(String amount) {
    return 'رصيدك $amount';
  }

  @override
  String get everyInAndOut => 'كل ما دخل وخرج';

  @override
  String get balanceNow => 'رصيدك الآن';

  @override
  String get howToTopUp => 'كيف أشحن؟';

  @override
  String get nothingInBalance => 'لا شيء بعد. أول شحن أو خصم يظهر هنا.';

  @override
  String get olderDays => 'الأيام السابقة';

  @override
  String topUpFrom(String shop) {
    return 'شحن من $shop';
  }

  @override
  String get commissionOfRide => 'عمولة رحلة';

  @override
  String get correctionOfBalance => 'تصحيح';

  @override
  String get youPaidCash => 'دفعت نقدًا';

  @override
  String get theAmount => 'المبلغ';

  @override
  String get whoTookIt => 'استلمها';

  @override
  String get youConfirmed => 'أكّدتها أنت';

  @override
  String get balanceAfterIt => 'رصيدك بعدها';

  @override
  String staysYours(String amount) {
    return 'يبقى لك $amount';
  }

  @override
  String afterCommission(String amount) {
    return 'بعد عمولتنا $amount';
  }

  @override
  String get allYours => 'كلها لك.';

  @override
  String freeUntil(String date) {
    return 'مجاني حتى $date';
  }

  @override
  String get freeNow => 'مجاني الآن';

  @override
  String get dayIsFull => 'اكتملت عمولة اليوم';

  @override
  String get monthIsFull => 'اكتملت عمولة الشهر';

  @override
  String get ourCommission => 'عمولتنا';

  @override
  String ourCommissionOf(String rate) {
    return 'عمولتنا $rate';
  }

  @override
  String get nothingBecauseFree => '0، لأنها مجانية';

  @override
  String get nothingBecauseFull => '0، اكتمل الحد';

  @override
  String get stayedYours => 'بقي لك';

  @override
  String get wouldHaveBeen => 'كانت العمولة ستكون';

  @override
  String get commissionComesLater => 'عمولتنا ورصيدك يظهران حين يعود الإنترنت.';

  @override
  String get noCommissionHere => 'لا عمولة على هذه الرحلة';

  @override
  String noMoreToday(String amount) {
    return 'أخذنا منك $amount اليوم، ولا نأخذ أكثر حتى الغد.';
  }

  @override
  String noMoreThisMonth(String amount) {
    return 'أخذنا منك $amount هذا الشهر، ولا نأخذ أكثر حتى الشهر القادم.';
  }

  @override
  String lastOfDay(String amount) {
    return 'بقي $amount حتى الحد، فأخذناها فقط. رحلاتك حتى الغد كلها لك.';
  }

  @override
  String lastOfMonth(String amount) {
    return 'بقي $amount حتى الحد، فأخذناها فقط. رحلاتك حتى الشهر القادم كلها لك.';
  }

  @override
  String afterRides(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count رحلة',
      many: '$count رحلة',
      few: '$count رحلات',
      two: 'رحلتين',
      one: 'رحلة واحدة',
    );
    return '$_temp0';
  }

  @override
  String lastsFor(String rides) {
    return 'يكفي نحو $rides';
  }

  @override
  String get lastsForNone => 'لا يكفي رحلة كاملة';

  @override
  String lastsTopUpSoon(String lasts) {
    return '$lasts. اشحن قريبًا.';
  }

  @override
  String yourBalance(String lasts) {
    return 'رصيدك $lasts.';
  }

  @override
  String ordersUntil(String amount) {
    return 'تصلك الطلبات حتى $amount';
  }

  @override
  String belowZeroWarning(String amount) {
    return 'رصيدك تحت الصفر. تصلك الطلبات حتى $amount.';
  }

  @override
  String get belowZero => 'تحت الصفر';

  @override
  String get ordersStopped => 'توقفت الطلبات';

  @override
  String get ordersStoppedTopUp => 'توقفت الطلبات. اشحن لتعود.';

  @override
  String get topUpToReturn => 'اشحن لتعود الطلبات';

  @override
  String stoppedAtWork(String amount) {
    return 'وصل رصيدك إلى $amount. اشحن أي مبلغ وتعود فورًا.';
  }

  @override
  String stoppedOffWork(String amount) {
    return 'وصل رصيدك إلى $amount. اشحن أي مبلغ لتبدأ العمل.';
  }

  @override
  String get weTakeNothing => 'لا نأخذ منك أي عمولة';

  @override
  String get weTakeNothingFromYou => 'لا نأخذ منك شيئًا';

  @override
  String untilDate(String date) {
    return 'حتى $date';
  }

  @override
  String get allPaidIsYours => 'كل ما يدفعه الزبون لك.';

  @override
  String thenWeTake(String rate) {
    return 'بعدها نأخذ $rate من كل رحلة، ونخبرك بالموعد هنا.';
  }

  @override
  String get ifItCost => 'لو كانت العمولة تعمل';

  @override
  String get ridesThisMonth => 'رحلاتك هذا الشهر';

  @override
  String get weWouldHaveTaken => 'كنا أخذنا منك';

  @override
  String get ifItCostWhat => 'نكتبها لك من الآن حتى تعرف ما ينتظرك.';

  @override
  String whatChangesOn(String date) {
    return 'ماذا يتغير في $date؟';
  }

  @override
  String get whatChangesThen => 'ماذا يتغير بعدها؟';

  @override
  String get commissionOfEach => 'عمولتنا من كل رحلة';

  @override
  String rideFor(String amount) {
    return 'رحلة بـ $amount';
  }

  @override
  String weTake(String amount) {
    return 'نأخذ $amount';
  }

  @override
  String get mostOfDay => 'أعلى ما نأخذه في اليوم';

  @override
  String noTopUpNow(String amount) {
    return 'لا تحتاج إلى الشحن الآن. وبعدها تعمل كالعادة حتى ينزل رصيدك إلى $amount، ثم تشحن.';
  }

  @override
  String get balanceIsSafe => 'رصيدك محفوظ';

  @override
  String get commissionToday => 'عمولة اليوم';

  @override
  String get commissionThisMonth => 'عمولة هذا الشهر';

  @override
  String takenOf(String taken, String cap) {
    return '$taken من $cap';
  }

  @override
  String get capsWhat => 'حين تصل إلى الحد لا نأخذ منك أكثر.';

  @override
  String get dayIsFullWhat => 'اكتملت عمولة اليوم. رحلاتك حتى الغد كلها لك.';

  @override
  String get monthIsFullWhat => 'اكتملت عمولة هذا الشهر. رحلاتك حتى الشهر القادم كلها لك.';

  @override
  String announcedFrom(String date, String changes) {
    return 'من $date: $changes. رحلاتك قبل ذلك تبقى على القديم.';
  }

  @override
  String announcedChange(String name, String now, String before) {
    return '$name $now بدل $before';
  }

  @override
  String get termRate => 'عمولة الرحلة';

  @override
  String get termCapRide => 'أعلى خصم للرحلة';

  @override
  String get termCapDay => 'أعلى خصم لليوم';

  @override
  String get termCapMonth => 'أعلى خصم للشهر';

  @override
  String get termMargin => 'ما ينزل إليه الرصيد تحت الصفر';

  @override
  String dayAndMonth(String day, String month) {
    return '$day $month';
  }

  @override
  String commissionFrom(String rate, String price) {
    return 'عمولة $rate من $price';
  }

  @override
  String get priceOfRide => 'سعر الرحلة';

  @override
  String get leftOfDay => 'بقي حتى حد اليوم';

  @override
  String get leftOfMonth => 'بقي حتى حد الشهر';

  @override
  String get takenFromBalance => 'خُصم من رصيدك';

  @override
  String get askAboutThis => 'لا أفهم هذا الخصم، أسألكم';

  @override
  String get myEarnings => 'دخلي';

  @override
  String get myEarningsWhat => 'ما استلمته وما بقي لك';

  @override
  String get aDay => 'يوم';

  @override
  String get aWeek => 'أسبوع';

  @override
  String get aMonth => 'شهر';

  @override
  String get earlier => 'السابق';

  @override
  String fromRides(String rides) {
    return 'من $rides';
  }

  @override
  String get receivedOfCustomers => 'استلمت من الزبائن';

  @override
  String get rideByRide => 'رحلة برحلة';

  @override
  String get dayByDay => 'يومًا بيوم';

  @override
  String get weekByWeek => 'أسبوعًا بأسبوع';

  @override
  String get noCommission => 'بلا عمولة';

  @override
  String get noRidesThatDay => 'لا رحلات في هذا اليوم.';

  @override
  String get noRidesThatWeek => 'لا رحلات في هذا الأسبوع.';

  @override
  String get noRidesThatMonth => 'لا رحلات في هذا الشهر.';

  @override
  String firstRideOn(String date) {
    return 'أول رحلة لك مع نوينا كانت في $date.';
  }

  @override
  String get withoutPetrol => 'لا نحسب هنا البنزين ومصاريف السيارة.';

  @override
  String get earningsFailed => 'لم نستطع فتح دخلك. كل رحلاتك محفوظة.';

  @override
  String get earningsNotRenewed => 'لم نستطع تحديث دخلك.';

  @override
  String get notHereYet => 'لم يصل هذا إلى هاتفك بعد. يظهر حين يعود الإنترنت.';

  @override
  String get stayedToday => 'بقي لك اليوم';

  @override
  String get ridesOfToday => 'رحلات اليوم';

  @override
  String get balanceFailed => 'لم نستطع فتح رصيدك. رصيدك محفوظ كما هو.';

  @override
  String lastArrived(String time) {
    return 'هذا آخر ما وصل إلى هاتفك، $time.';
  }

  @override
  String get payStep1 => 'اذهب إلى وكيل، أو إلى مكتبنا.';

  @override
  String get payStep2 => 'أعطه رقم هاتفك والمبلغ نقدًا.';

  @override
  String get payStep3 => 'يظهر المبلغ على هاتفك. أكّده قبل أن تخرج.';

  @override
  String openUntil(String time) {
    return 'مفتوح حتى $time';
  }

  @override
  String get openAllDay => 'مفتوح طوال اليوم';

  @override
  String get openUntilMidnight => 'مفتوح حتى منتصف الليل';

  @override
  String closedOpensAt(String time) {
    return 'مغلق الآن، يفتح $time';
  }

  @override
  String opensTomorrow(String time) {
    return 'يفتح غدًا $time';
  }

  @override
  String opensOn(String day, String time) {
    return 'يفتح $day $time';
  }

  @override
  String closedTodayAnd(String opens) {
    return 'مغلق اليوم، $opens';
  }

  @override
  String closedNowAnd(String opens) {
    return 'مغلق الآن، $opens';
  }

  @override
  String get callIt => 'اتصل';

  @override
  String callShop(String shop) {
    return 'اتصل بـ $shop';
  }

  @override
  String get topUpsStopped => 'الشحن متوقف الآن. رصيدك محفوظ، ونخبرك هنا حين يعود.';

  @override
  String get topUpsNotBegun => 'لم يبدأ الشحن بعد. نخبرك هنا حين يبدأ.';

  @override
  String get noShops => 'لا وكلاء في القائمة الآن. نخبرك هنا حين يبدأ أولهم.';

  @override
  String get shopsFailed => 'لم نستطع فتح قائمة الوكلاء.';

  @override
  String get shopsOfLastTime => 'قائمة الوكلاء من آخر مرة. ستحتاج إلى الإنترنت عند الوكيل لتؤكد المبلغ.';

  @override
  String get shopsNotRenewed => 'هذه قائمة آخر مرة، ولم نستطع تحديثها. اتصل بالوكيل قبل أن تذهب إليه.';

  @override
  String get didYouPay => 'هل دفعت المبلغ؟';

  @override
  String get topUpArrived => 'وصل الشحن';

  @override
  String get timeIsOver => 'انتهى الوقت';

  @override
  String get shopTookItBack => 'ألغى الوكيل الشحن';

  @override
  String get balanceUnchanged => 'لم يتغير رصيدك';

  @override
  String inCashTo(String shop) {
    return 'نقدًا إلى $shop';
  }

  @override
  String answerAfterPaying(String amount) {
    return 'أجب بعد أن تدفع. يصير رصيدك $amount حين تؤكد.';
  }

  @override
  String get answerNeedsInternet => 'نحتاج إلى الإنترنت لنسجل جوابك.';

  @override
  String yesPaid(String amount) {
    return 'نعم، دفعت $amount';
  }

  @override
  String get notThisAmount => 'لا، ليس هذا المبلغ';

  @override
  String leftToAnswer(String time) {
    return 'بقي $time للجواب';
  }

  @override
  String grewBy(String amount, String shop) {
    return 'زاد $amount من $shop';
  }

  @override
  String tookItBackWhat(String amount) {
    return 'لم ندخل شيئًا في رصيدك. إن دفعت $amount، فاستعدها منه قبل أن تخرج.';
  }

  @override
  String timeIsOverWhat(String time) {
    return 'مرّت $time بلا جواب، فلم نسجل شيئًا. إن دفعت، فاطلب من الوكيل إعادة المال أو كتابة المبلغ من جديد.';
  }

  @override
  String get declinedWhat => 'لم نضف شيئًا. اطلب من الوكيل كتابة المبلغ الصحيح، أو إعادة المال.';

  @override
  String didYouPayAmount(String amount) {
    return 'هل دفعت $amount؟';
  }

  @override
  String waitsForYou(String time) {
    return 'ينتظر تأكيدك، بقي $time';
  }

  @override
  String minutesLeft(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count دقيقة',
      many: '$count دقيقة',
      few: '$count دقائق',
      two: 'دقيقتان',
      one: 'دقيقة واحدة',
    );
    return '$_temp0';
  }

  @override
  String secondsOnly(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count ثانية',
      many: '$count ثانية',
      few: '$count ثوانٍ',
      two: 'ثانيتان',
      one: 'ثانية واحدة',
      zero: 'لحظة',
    );
    return '$_temp0';
  }

  @override
  String get notPaidInFull => 'لم يدفع كاملًا؟';

  @override
  String restOfPrice(String amount) {
    return 'بقي $amount من السعر.';
  }

  @override
  String get weAskCustomer => 'نسأل الزبون، وإن صحّ ذلك نعيد لك العمولة كاملة.';

  @override
  String get tellNawaina => 'أخبر نوينا';

  @override
  String get correctReceived => 'عدّل المبلغ الذي استلمته';

  @override
  String get customerPaidLess => 'لم يدفع الزبون كاملًا؟';

  @override
  String get howMuchPaid => 'كم دفع الزبون؟';

  @override
  String get lessThanPrice => 'اكتب أقل من السعر';

  @override
  String get reportTooLate => 'مرّ وقت طويل على هذه الرحلة، فلم نعد نستطيع أن نسأل الزبون عنها.';

  @override
  String get reportSent => 'وصلنا بلاغك';

  @override
  String reportSentWhat(String amount) {
    return 'نسأل الزبون. إن صحّ ذلك، نعيد لك العمولة كاملة، $amount. تجد الجواب في «رحلاتي».';
  }

  @override
  String get reportSentFree => 'نسأل الزبون. تجد الجواب في «رحلاتي».';

  @override
  String get reportYes => 'أعدنا لك العمولة';

  @override
  String reportYesWhat(String amount) {
    return 'تأكدنا أن الزبون لم يدفع كاملًا. أعدنا $amount إلى رصيدك.';
  }

  @override
  String commissionBackAfterAll(String amount) {
    return 'أعدنا $amount إلى رصيدك. تجد السبب في «رصيدي».';
  }

  @override
  String get reportTrue => 'تأكدنا من بلاغك';

  @override
  String get reportTrueWhat => 'تأكدنا أن الزبون لم يدفع كاملًا. لم نأخذ منك عمولة على هذه الرحلة.';

  @override
  String get reportNo => 'بقيت العمولة كما هي';

  @override
  String get reportNoShort => 'بقيت العمولة';

  @override
  String get nothingGivenBack => '0، أعدناها لك';

  @override
  String get didYouReceive => 'هل استلمت المبلغ؟';

  @override
  String didYouReceiveAmount(String amount) {
    return 'هل استلمت $amount؟';
  }

  @override
  String inCashFrom(String name) {
    return 'نقدًا من $name';
  }

  @override
  String get ourOffice => 'مكتب نوينا';

  @override
  String answerAfterCounting(String amount) {
    return 'أجب بعد أن تعدّ المال في يدك. يصير رصيدك $amount حين تؤكد.';
  }

  @override
  String yesReceived(String amount) {
    return 'نعم، استلمت $amount';
  }

  @override
  String get moneyGivenBack => 'أعدنا لك المال';

  @override
  String shrankBy(String amount) {
    return 'نقص $amount، وهي الآن معك';
  }

  @override
  String get teamTookItBack => 'ألغى الموظف الاستعادة';

  @override
  String teamTookItBackWhat(String amount) {
    return 'لم نخصم شيئًا من رصيدك. إن أخذت $amount، فأعدها إلى الموظف.';
  }

  @override
  String timeIsOverPayout(String time) {
    return 'مرّت $time بلا جواب، فلم نسجل شيئًا. اطلب من الموظف أن يعيدها.';
  }

  @override
  String get declinedPayout => 'لم نخصم شيئًا. اطلب من الموظف كتابة المبلغ الصحيح.';

  @override
  String balanceChangedMeanwhile(String amount) {
    return 'تغيّر رصيدك أثناء الانتظار، فلم نخصم شيئًا. أعد $amount إلى الموظف، واطلب منه كتابة المبلغ من جديد.';
  }

  @override
  String get takeBalanceHome => 'أريد استعادة رصيدي';

  @override
  String get takeHome => 'استعادة رصيدك';

  @override
  String get youCanTake => 'يمكنك استعادة';

  @override
  String restIsGift(String amount) {
    return 'من رصيدك $amount. الباقي هدية منا، تستعمله في العمل.';
  }

  @override
  String restIsSmall(String amount) {
    return 'أصغر ورقة 10 ل.س، فيبقى $amount في رصيدك';
  }

  @override
  String get allWasPaidIn => 'دفعتها أنت ولم تستعملها';

  @override
  String get comeToOffice => 'تعال إلى مكتبنا ومعك هويتك. نعطيك المال، وتؤكد على هاتفك.';

  @override
  String get weAdded => 'أضفنا إلى رصيدك';

  @override
  String get weDeducted => 'خصمنا من رصيدك';

  @override
  String topUpTakenBack(String shop) {
    return 'ألغينا شحنًا من $shop';
  }

  @override
  String get payoutTakenBack => 'ألغينا استعادة رصيدك';

  @override
  String get balanceGivenBack => 'أعدنا لك من رصيدك';

  @override
  String get youReceivedCash => 'استلمت نقدًا';

  @override
  String get whoGaveIt => 'سلّمها';

  @override
  String get theReason => 'السبب';

  @override
  String get whoWroteIt => 'سجّلها';

  @override
  String get whoApprovedIt => 'وافق عليها';

  @override
  String get lineGone => 'أُلغي هذا السطر بسطر جديد.';

  @override
  String get commissionLineGone => 'أعدنا هذه العمولة بسطر جديد.';

  @override
  String get emergency => 'طوارئ';

  @override
  String get inDanger => 'هل أنت في خطر؟';

  @override
  String get callPolice => 'اتصل بالشرطة';

  @override
  String get weSendPlace => 'ونرسل مكانك إلى فريق نوينا فورًا.';

  @override
  String get weSendPlaceLater => 'المكالمة تعمل بلا إنترنت. ونرسل مكانك إلى فريق نوينا حين يعود.';

  @override
  String get tellPolice => 'قل للشرطة';

  @override
  String get iAmNear => 'أنا قرب';

  @override
  String get myWay => 'طريقي';

  @override
  String fromPlaceTo(String from, String to) {
    return 'من $from إلى $to';
  }

  @override
  String get itsPlate => 'اللوحة';

  @override
  String get callForHelp => 'طلب المساعدة';

  @override
  String get askedForHelp => 'طلبت المساعدة';

  @override
  String get openIt => 'افتح';

  @override
  String withYouNow(String name) {
    return 'معك الآن $name';
  }

  @override
  String get followedWhat => 'يرى الفريق مكانك على الخريطة، وستصلك مكالمة منه.';

  @override
  String get followedPlaceless => 'ستصلك مكالمة من الفريق. قل فيها أين أنت، فلا نعرف مكانك.';

  @override
  String get helpSending => 'نرسل مكانك';

  @override
  String get stayOnLine => 'ابقَ على الخط مع الشرطة.';

  @override
  String get helpRinging => 'وصل مكانك إلى فريق نوينا';

  @override
  String get helpRingingWhat => 'نرن الآن عند فريقنا. ابقَ على الخط مع الشرطة.';

  @override
  String get helpUnanswered => 'وصل مكانك، ولم يجب أحد بعد';

  @override
  String get helpUnansweredPlaceless => 'وصل نداؤك، ولم يجب أحد بعد';

  @override
  String get helpUnansweredWhat => 'نرن الآن عند الفريق كله. لا تنتظرنا، اتصل بالشرطة.';

  @override
  String helpAbandoned(String name) {
    return 'انقطع الاتصال مع $name، ونرن عند الجميع';
  }

  @override
  String get helpAbandonedWhat => 'لا تنتظرنا، اتصل بالشرطة. مكانك ما زال يصلنا.';

  @override
  String get helpUnsent => 'لا إنترنت، فلم يصل مكانك بعد';

  @override
  String get helpUnsentWhat => 'اتصل بالشرطة، المكالمة تعمل بلا إنترنت. نرسل مكانك وحدنا حين يعود.';

  @override
  String get helpCut => 'انقطع الإنترنت بعد أن وصل نداؤك';

  @override
  String get helpPlaceless => 'وصل نداؤك، ولا نعرف مكانك';

  @override
  String andPlaceless(String what) {
    return '$what، ولا نعرف مكانك';
  }

  @override
  String get helpPlacelessRefused => 'قل للشرطة أين أنت. هاتفك لا يسمح لنا بمكانك.';

  @override
  String get helpPlacelessWhat => 'قل للشرطة أين أنت. هاتفك لا يجد مكانك بعد.';

  @override
  String get allowPlace => 'اسمح بمكاني';

  @override
  String get callTeam => 'اتصل بفريق نوينا';

  @override
  String get fineNow => 'أنا بخير الآن';

  @override
  String get fineArrived => 'وصلنا أنك بخير';

  @override
  String get fineArrivedWhat => 'يتصل بك الفريق ليتأكد منك، ثم يغلق النداء.';

  @override
  String get fineHeard => 'وصلنا أنك بخير. يتصل بك الفريق ليتأكد منك، ثم يغلق النداء.';

  @override
  String get fineLater => 'نخبر الفريق أنك بخير حين يعود الإنترنت.';

  @override
  String pressedAt(String time) {
    return 'ضغطت الزر $time.';
  }

  @override
  String get captainNotTold => 'لا نخبر الكابتن بذلك.';

  @override
  String get customerNotTold => 'لا نخبر الزبون بذلك.';

  @override
  String get helpClosed => 'أُغلق النداء';

  @override
  String get helpClosedWhat => 'إن احتجت إلينا، الزر في مكانه.';

  @override
  String get backToTheRide => 'عد إلى الرحلة';

  @override
  String get goBack => 'ارجع';

  @override
  String get sendingPlaceText => 'نرسل مكانك إلى فريق نوينا.';

  @override
  String get sendPlaceToFamily => 'أرسل مكاني إلى أهلي';

  @override
  String get needHelp => 'أحتاج إلى مساعدة';

  @override
  String iAmNearPlace(String place) {
    return 'أنا قرب $place.';
  }

  @override
  String iAmAtPoint(String link) {
    return 'أنا هنا على الخريطة: $link';
  }

  @override
  String iAmOnWay(String from, String to) {
    return 'أنا على الطريق من $from إلى $to.';
  }

  @override
  String inThisCar(String car, String plate) {
    return 'أنا في $car، لوحتها $plate.';
  }

  @override
  String get followHere => 'تابعوني هنا:';

  @override
  String get shareRide => 'شارك رحلتك';

  @override
  String get familySees => 'أهلك يرون رحلتك';

  @override
  String shareComing(String name, String car, String plate) {
    return 'يأتيني الكابتن $name، $car، لوحة $plate.';
  }

  @override
  String shareRiding(String name, String car, String plate) {
    return 'أنا مع الكابتن $name، $car، لوحة $plate.';
  }

  @override
  String get shareGoes => 'نوينا الذهاب…';

  @override
  String get shareGoing => 'نوينا… وصرت في الطريق';

  @override
  String shareGoal(String place) {
    return 'وجهتي $place.';
  }

  @override
  String shareGoalIn(String place, String minutes) {
    return 'وجهتي $place، وأصل خلال $minutes تقريبًا.';
  }

  @override
  String get followTheCar => 'تابعوا السيارة على الخريطة:';

  @override
  String get shareNote => 'من يفتح الرابط يرى السيارة حتى تصل، ثم يرى أنك وصلت لساعتين فقط.';

  @override
  String get sendIt => 'أرسلها';

  @override
  String get sharedWhat => 'كل من عنده الرابط يرى السيارة على الخريطة، واسم الكابتن ولوحته.';

  @override
  String get sendToAnother => 'أرسل الرابط إلى شخص آخر';

  @override
  String get stopSharing => 'أوقف المشاركة';

  @override
  String get shareOffline => 'نحتاج إلى الإنترنت لنصنع الرابط.';

  @override
  String get stopShareOffline => 'الرابط ما زال يعمل. نحتاج إلى الإنترنت لنوقفه.';

  @override
  String positionLost(String minutes) {
    return 'لم يصلنا مكان السيارة منذ $minutes. تتحرك وحدها حين تعود الشبكة.';
  }

  @override
  String get areaUnsafe => 'المنطقة خطرة';

  @override
  String get neverCounts => 'لا يؤثر عليك أبدًا';

  @override
  String get carBrokeNow => 'السيارة تعطلت';

  @override
  String get roadClosed => 'الطريق مغلق';

  @override
  String get sudden => 'ظرف طارئ';

  @override
  String get youLeft => 'تركت الرحلة';

  @override
  String get safetyFirst => 'سلامتك أولًا. لا يؤثر هذا على تقييمك ولا على طلباتك.';

  @override
  String anotherCarFor(String name) {
    return 'نبحث ل$name عن سيارة أخرى.';
  }

  @override
  String get writeToThem => 'راسله';

  @override
  String numberHiddenFromCaptain(String days) {
    return 'رقمك لا يظهر للكابتن. تُغلق المحادثة بعد الرحلة، وتُمحى بعد $days.';
  }

  @override
  String numberHiddenFromCustomer(String days) {
    return 'رقمك لا يظهر للزبون. تُغلق المحادثة بعد الرحلة، وتُمحى بعد $days.';
  }

  @override
  String afterDays(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count يوم',
      many: '$count يومًا',
      few: '$count أيام',
      two: 'يومين',
      one: 'يوم واحد',
    );
    return '$_temp0';
  }

  @override
  String get messageWaits => 'تنتظر الإنترنت';

  @override
  String get messageLate => 'لم تصل. انتهت الرحلة.';

  @override
  String messageLost(int count, String name, String text) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'لم تصل $count رسالة إلى $name، آخرها: «$text»',
      many: 'لم تصل $count رسالة إلى $name، آخرها: «$text»',
      few: 'لم تصل $count رسائل إلى $name، آخرها: «$text»',
      two: 'لم تصل رسالتان إلى $name، آخرهما: «$text»',
      one: 'لم تصل رسالتك إلى $name: «$text»',
    );
    return '$_temp0';
  }

  @override
  String messageNotYet(String name, String text) {
    return 'لم نتأكد بعد من وصول رسالتك إلى $name: «$text»';
  }

  @override
  String get messageFailed => 'لم تصل. أرسلها مرة ثانية';

  @override
  String get messageSending => 'تُرسل الآن';

  @override
  String chatClosedAt(String time) {
    return 'انتهت الرحلة $time، وأُغلقت المحادثة.';
  }

  @override
  String get chatClosed => 'انتهت الرحلة، وأُغلقت المحادثة.';

  @override
  String get teamTellsCaptain => 'تحتاج شيئًا من هذه الرحلة؟ فريق نوينا ينقل كلامك إلى الكابتن.';

  @override
  String get teamTellsCustomer => 'تحتاج شيئًا من هذه الرحلة؟ فريق نوينا ينقل كلامك إلى الزبون.';

  @override
  String get writeToTeam => 'اكتب لفريق نوينا';

  @override
  String get sendsAlone => 'تُرسل رسالتك وحدها حين يعود.';

  @override
  String get messagesComeLater => 'ما كُتب هنا من قبل يظهر حين يعود.';

  @override
  String get writeMessage => 'اكتب رسالة';

  @override
  String get sendMessage => 'أرسل';

  @override
  String get messageTooLong => 'رسالتك طويلة. اجعلها 500 حرف على الأكثر، أو أرسلها في رسالتين.';

  @override
  String get you => 'أنت';

  @override
  String get quickComing => 'أنا قادم';

  @override
  String get quickWait => 'انتظرني دقيقتين';

  @override
  String get quickWhereAreYou => 'أين أنت؟';

  @override
  String get quickHere => 'وصلت';

  @override
  String get quickTwoMinutes => 'دقيقتان وأصل';

  @override
  String get quickWhereDoYouStand => 'أين تقف؟';

  @override
  String get answerIt => 'رد';

  @override
  String nameAndCount(String name, int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count رسالة',
      many: '$count رسالة',
      few: '$count رسائل',
      two: 'رسالتان',
    );
    return '$name، $_temp0';
  }

  @override
  String teamNote(String days) {
    return 'هنا كل ما كتبته لنا وكل ما أجبناك به. تُمحى كل رسالة بعد $days.';
  }

  @override
  String get teamHasIt => 'وصلتنا رسالتك. يرد عليك أحد الفريق هنا.';

  @override
  String nameOfNawaina(String name) {
    return '$name من نوينا';
  }

  @override
  String get quickComplaint => 'أين وصلت شكواي؟';

  @override
  String get quickPrice => 'سؤال عن السعر';

  @override
  String get quickApp => 'مشكلة في التطبيق';

  @override
  String get quickNoOrders => 'لا تصلني طلبات';

  @override
  String get quickMap => 'مشكلة في الخريطة';

  @override
  String get quickOtherCar => 'أريد تغيير سيارتي';

  @override
  String get teamAnswersHere => 'نرد عليك هنا في التطبيق';

  @override
  String get teamAnswered => 'وصلك جواب من فريق نوينا';

  @override
  String howWasRideWith(String name) {
    return 'كيف كانت رحلتك مع $name؟';
  }

  @override
  String howWas(String name) {
    return 'كيف كان $name؟';
  }

  @override
  String starWord(String stars) {
    String _temp0 = intl.Intl.selectLogic(stars, {
      's1': 'سيئة',
      's2': 'أقل من المتوقع',
      's3': 'مقبولة',
      's4': 'جيدة',
      'other': 'ممتازة',
    });
    return '$_temp0';
  }

  @override
  String starsOfFive(String stars) {
    return '$stars من 5';
  }

  @override
  String get thankYou => 'شكرًا لك';

  @override
  String get lowIsRead => 'نقرأ كل تقييم منخفض. لا يعرف الكابتن من كتبه.';

  @override
  String get ratingReachesCaptain => 'يصل تقييمك إلى الكابتن مجموعًا مع غيره، بلا اسمك.';

  @override
  String get ratingReachesThem => 'يصل إليه مجموعًا مع غيره، بلا اسمك.';

  @override
  String get ratingSeenByCaptains => 'يراه الكباتن مجموعًا مع غيره، بلا اسمك.';

  @override
  String rateUntilDate(String date) {
    return 'يمكنك التقييم حتى $date.';
  }

  @override
  String get sendRating => 'أرسل التقييم';

  @override
  String get later => 'لاحقًا';

  @override
  String get ratingTimeOver => 'انتهت مدة التقييم.';

  @override
  String tagOfCaptain(String tag) {
    String _temp0 = intl.Intl.selectLogic(tag, {
      'clean_car': 'سيارة نظيفة',
      'calm_driving': 'قيادة هادئة',
      'polite': 'كابتن لبق',
      'on_time': 'وصل بسرعة',
      'late': 'تأخر',
      'fast_driving': 'قيادة مسرعة',
      'dirty_car': 'سيارة غير نظيفة',
      'asked_for_more': 'طلب سعرًا أعلى',
      'other': 'تعامل غير لائق',
    });
    return '$_temp0';
  }

  @override
  String tagOfCustomer(String tag) {
    String _temp0 = intl.Intl.selectLogic(tag, {
      'polite': 'لبق',
      'was_ready': 'كان جاهزًا',
      'clear_address': 'عنوان واضح',
      'kept_waiting': 'تأخر عليّ',
      'did_not_pay_all': 'لم يدفع كاملًا',
      'wrong_address': 'عنوان غير صحيح',
      'other': 'تعامل غير لائق',
    });
    return '$_temp0';
  }

  @override
  String get isNew => 'جديد';

  @override
  String averageIs(String average) {
    return 'التقييم $average من 5';
  }

  @override
  String get myRating => 'تقييمي';

  @override
  String averageOfLast(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'معدل آخر $count تقييم',
      many: 'معدل آخر $count تقييمًا',
      few: 'معدل آخر $count تقييمات',
    );
    return '$_temp0';
  }

  @override
  String get outOfFive => 'من 5';

  @override
  String get whatCustomersSaid => 'ماذا قال الزبائن؟';

  @override
  String howAverageChanges(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count تقييم جديد',
      many: '$count تقييمًا جديدًا',
      few: '$count تقييمات جديدة',
      two: 'تقييمين جديدين',
      one: 'تقييم جديد واحد',
    );
    return 'لا نظهر من كتب ولا من أي رحلة، لذلك يتغير المعدل ليلًا بعد $_temp0 على الأقل. ولا يغيّر عدد الطلبات التي تصلك.';
  }

  @override
  String ratingsSoFar(int count, int left) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count تقييم',
      many: '$count تقييمًا',
      few: '$count تقييمات',
      two: 'تقييمان',
      one: 'تقييم واحد',
    );
    String _temp1 = intl.Intl.pluralLogic(
      left,
      locale: localeName,
      other: '$left',
      few: '$left',
      two: 'اثنان',
      one: 'واحد',
    );
    return 'وصلك $_temp0، وبقي $_temp1';
  }

  @override
  String get noRatingsYet => 'لم يصلك تقييم بعد';

  @override
  String averageWaits(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count تقييم',
      many: '$count تقييمًا',
      few: '$count تقييمات',
      two: 'تقييمين',
      one: 'تقييم واحد',
    );
    return 'يظهر المعدل بعد $_temp0، حتى لا يظلمك تقييم واحد. الآن يرى الزبائن كلمة «جديد» بجانب اسمك.';
  }

  @override
  String averageShownAfter(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count تقييم',
      many: '$count تقييمًا',
      few: '$count تقييمات',
      two: 'تقييمين',
      one: 'تقييم واحد',
    );
    return 'يظهر بعد $_temp0';
  }

  @override
  String complaintTitle(String number) {
    return 'شكوى $number';
  }

  @override
  String get kindPaidMore => 'دفعت أكثر من السعر';

  @override
  String get kindCaptainRude => 'الكابتن لم يكن لائقًا';

  @override
  String get kindDriving => 'الطريق أو القيادة';

  @override
  String get kindOther => 'شيء آخر';

  @override
  String get kindNotPaid => 'لم يدفع كاملًا';

  @override
  String get kindBehaviour => 'تعامل الزبون';

  @override
  String get kindDamage => 'ضرر في السيارة';

  @override
  String get notPaidWhat => 'تعود إليك العمولة بعد أن نتأكد';

  @override
  String get whatProblem => 'ما المشكلة؟';

  @override
  String get problemWithRide => 'عندي مشكلة في هذه الرحلة';

  @override
  String get problemOfCustomer => 'السعر أو الكابتن أو الطريق';

  @override
  String get problemOfCaptain => 'المبلغ أو الزبون أو السيارة';

  @override
  String get writeWhatHappened => 'اكتب ماذا حدث';

  @override
  String howMuchPaidTo(String name) {
    return 'كم دفعت لـ$name؟';
  }

  @override
  String get writeHowMuch => 'اكتب كم دفعت';

  @override
  String get notMoreThanDue => 'المبلغ ليس أكثر من المطلوب';

  @override
  String get yourDiscount => 'خصمك';

  @override
  String get cashDueWas => 'كان عليك نقدًا';

  @override
  String get nothingWasDue => 'لم يكن عليك شيء';

  @override
  String get youPaidMore => 'دفعت زيادة';

  @override
  String notAboveDue(String amount) {
    return 'كان عليك $amount نقدًا، وما كتبته ليس أكثر منها. إن كانت المشكلة في شيء آخر، ارجع واختره.';
  }

  @override
  String get endsWithZero => 'اكتب مبلغًا ينتهي بصفر.';

  @override
  String get whatDidHeSay => 'ماذا قال لك؟ (اختياري)';

  @override
  String get whoReadsComplaint =>
      'يقرؤها فريق نوينا، ويسأل الكابتن عن رأيه. لا يظهر له اسمك، لكنه يعرف الرحلة.';

  @override
  String get whoReadsProblem => 'يقرؤها فريق نوينا. ربما نسأل الزبون عن رأيه، بلا رقمك.';

  @override
  String get sendComplaint => 'أرسل الشكوى';

  @override
  String get sendProblem => 'أرسل';

  @override
  String get complaintTooLate => 'انتهى وقت الشكوى عن هذه الرحلة. اكتب لفريق نوينا، ونساعدك.';

  @override
  String get complaintNotNow => 'لا تستطيع أن تشتكي من هذه الرحلة. اكتب لفريق نوينا، ونساعدك.';

  @override
  String yourComplaint(String number) {
    return 'شكواك $number';
  }

  @override
  String get complaintAnswered => 'وصل جوابنا، اقرأه';

  @override
  String complaintIsLooked(String when) {
    return 'نراجعها، ونجيبك قبل $when';
  }

  @override
  String get complaintIsLate => 'تأخرنا عليك، وهي الآن عند المالك';

  @override
  String problemArrived(String number) {
    return 'وصلت مشكلتك، رقمها $number';
  }

  @override
  String problemAnswerBy(String when) {
    return 'نجيبك هنا قبل $when.';
  }

  @override
  String discountMade(String amount) {
    return 'صار لك خصم $amount';
  }

  @override
  String get discountMadeWhat => 'تدفع أقل بهذا المبلغ في رحلتك القادمة. نطبّقه وحدنا، ولا ينتهي.';

  @override
  String get weClosedIt => 'أغلقنا الشكوى';

  @override
  String discountUndone(String amount) {
    return 'ألغينا خصم $amount';
  }

  @override
  String get weAreLate => 'تأخرنا عليك';

  @override
  String weAreLateWhat(String when) {
    return 'وعدناك بجواب قبل $when ولم نفِ. شكواك الآن عند المالك.';
  }

  @override
  String get weLookAtIt => 'نراجع شكواك';

  @override
  String weAnswerBy(String when) {
    return 'نجيبك قبل $when.';
  }

  @override
  String get stepArrived => 'وصلت شكواك';

  @override
  String get stepAsked => 'سألنا الكابتن';

  @override
  String get stepAnswer => 'جوابنا';

  @override
  String paidSoMuch(String amount) {
    return 'دفعت $amount';
  }

  @override
  String get notHappenedYet => 'لم يحدث بعد';

  @override
  String get theyAnswered => 'أجاب، وقرأنا جوابه';

  @override
  String get noAnswerInTime => 'لم يصلنا جوابه في الوقت';

  @override
  String get notAsked => 'لم نحتج إلى سؤاله';

  @override
  String waitForAnswer(String when) {
    return 'ننتظر جوابه حتى $when';
  }

  @override
  String get weApologise => 'نعتذر منك.';

  @override
  String get addSomething => 'أضف شيئًا';

  @override
  String get disagree => 'لا أوافق على الجواب';

  @override
  String get disagreeShort => 'لا أوافق';

  @override
  String get orderWithDiscount => 'اطلب رحلة بالخصم';

  @override
  String get askAboutRide => 'نسألك عن رحلة';

  @override
  String askAboutRideNumber(String number) {
    return 'نسألك عن رحلة $number';
  }

  @override
  String answerBefore(String when) {
    return 'أجب قبل $when';
  }

  @override
  String captainWroteUs(String kind) {
    return 'كتب لنا الكابتن: $kind';
  }

  @override
  String customerSaidPaid(String amount) {
    return 'قال الزبون إنه دفع $amount';
  }

  @override
  String get hearYouFirst => 'ماذا حدث؟ نسمع منك قبل أن نقرر أي شيء.';

  @override
  String get inYourWords => 'اكتب بكلماتك';

  @override
  String get orInYourWords => 'أو اكتب بكلماتك';

  @override
  String gotOnly(String amount) {
    return 'استلمت $amount فقط';
  }

  @override
  String get gotNothing => 'لم أستلم شيئًا';

  @override
  String get askedForMore => 'نعم، طلبت زيادة';

  @override
  String get chooseOrWrite => 'اختر جوابًا أو اكتبه';

  @override
  String get sendMyAnswer => 'أرسل جوابي';

  @override
  String timeToAnswer(String when) {
    return 'أمامك حتى $when. بعدها نقرر بما عندنا.';
  }

  @override
  String get answerArrived => 'وصل جوابك';

  @override
  String get answerOfCustomerWhat => 'شكرًا لك. نكتب لك إن احتجنا إلى شيء آخر.';

  @override
  String get answerOfCaptainWhat => 'نقرأ ما قلتماه، ثم نخبرك بالقرار هنا.';

  @override
  String get answerTooLate => 'انتهى وقت الجواب، ونقرر بما عندنا. إن كان عندك شيء مهم، اكتب لفريق نوينا.';

  @override
  String get decidedBefore => 'قررنا في هذه الشكوى قبل أن يصل جوابك. إن كان عندك شيء مهم، اكتب لفريق نوينا.';

  @override
  String deductedFromYou(String amount) {
    return 'خصمنا $amount من رصيدك';
  }

  @override
  String deductedNotice(String amount) {
    return 'خصمنا $amount من رصيدك، وأعدناها إلى زبون.';
  }

  @override
  String get readReason => 'اقرأ السبب';

  @override
  String get closedNothing => 'أُغلقت بلا أي إجراء';

  @override
  String closedNothingNotice(String number) {
    return 'أغلقنا شكوى عن رحلة $number بلا أي إجراء.';
  }

  @override
  String problemAnswered(String number) {
    return 'وصل جوابنا عن مشكلتك $number.';
  }

  @override
  String get returnedAsDiscount => 'أعدنا الزيادة إلى الزبون خصمًا في رحلته القادمة.';

  @override
  String get nothingChanged => 'لم يتغير شيء في رصيدك ولا في حسابك.';

  @override
  String backToYou(String amount) {
    return 'أعدنا $amount إلى رصيدك';
  }

  @override
  String get hadToPayCash => 'كان عليه نقدًا';

  @override
  String get customerSaidHePaid => 'قال الزبون إنه دفع';

  @override
  String get weConfirmed => 'المبلغ الذي أكدناه';

  @override
  String get yourAnswer => 'جوابك';

  @override
  String get warningFromTeam => 'تنبيه من فريق نوينا';

  @override
  String get readBeforeNext => 'اقرأه قبل رحلتك القادمة';

  @override
  String warningByAlone(String name, String when) {
    return 'من $name، $when.';
  }

  @override
  String warningBy(String name, String when, String number) {
    return 'من $name، $when، عن رحلة $number.';
  }

  @override
  String get iReadIt => 'قرأته';

  @override
  String get forgotInCar => 'نسيت شيئًا في السيارة';

  @override
  String get askCaptainNow => 'نسأل الكابتن الآن';

  @override
  String get forgotTitle => 'نسيت شيئًا';

  @override
  String get whatForgot => 'ماذا نسيت؟';

  @override
  String get forgotExample => 'حقيبة سوداء، في المقعد الخلفي';

  @override
  String questionReaches(String name) {
    return 'يصل سؤالك إلى $name فورًا، بلا رقمك.';
  }

  @override
  String get writeWhatForgot => 'اكتب ماذا نسيت';

  @override
  String get askTheCaptain => 'اسأل الكابتن';

  @override
  String lostAsked(String name) {
    return 'سألنا $name عمّا نسيته';
  }

  @override
  String lostAskedWhat(String when) {
    return 'نخبرك هنا حين يجيب. إن لم يجب قبل $when، يتصل به فريقنا.';
  }

  @override
  String lostFound(String name) {
    return 'وجد $name ما نسيته';
  }

  @override
  String get lostFoundWhat => 'هو محفوظ عنده. يتصل بك فريق نوينا لترتيب التسليم.';

  @override
  String lostNotFound(String name) {
    return 'لم يجد $name ما نسيته';
  }

  @override
  String get lostNotFoundWhat => 'بحث في السيارة ولم يجد شيئًا. إن تذكرت مكانًا آخر، اكتب لنا.';

  @override
  String lostLate(String name) {
    return 'لم يجب $name بعد';
  }

  @override
  String get lostLateWhat => 'يتصل به فريقنا الآن، ثم نخبرك.';

  @override
  String get lostReturned => 'استلمت ما نسيته';

  @override
  String get lostReturnedWhat => 'سعدنا بأنه عاد إليك.';

  @override
  String get writeToUs => 'اكتب لنا';

  @override
  String quoted(String words) {
    return '«$words»';
  }

  @override
  String forgotInYourCar(String name) {
    return 'نسي $name شيئًا في سيارتك';
  }

  @override
  String forgotRide(String when, String place) {
    return 'رحلة $when إلى $place.';
  }

  @override
  String get foundIt => 'وجدته';

  @override
  String get notFoundIt => 'لم أجده';

  @override
  String get keepItSafe => 'شكرًا لك. احتفظ به، ويتصل بك فريق نوينا لترتيب التسليم.';

  @override
  String weToldThem(String name) {
    return 'وصل جوابك إلى $name: لم تجده. إن وجدته لاحقًا، اكتب لفريق نوينا.';
  }

  @override
  String youReturnedIt(String name) {
    return 'سلّمته إلى $name. شكرًا لك.';
  }

  @override
  String get foundSomething => 'وجدت غرضًا في السيارة';

  @override
  String get weBringItBack => 'نوصله إلى صاحبه';

  @override
  String payInsteadOf(String cash, String price) {
    return 'تدفع $cash بدل $price';
  }

  @override
  String get payNothing => 'لا تدفع شيئًا';

  @override
  String discountOfYours(String amount) {
    return 'خصمك $amount من فريق نوينا.';
  }

  @override
  String discountLeaves(String left) {
    return 'خصمك يكفي هذه الرحلة، ويبقى لك $left لما بعدها.';
  }

  @override
  String get discountCovers => 'خصمك يكفي هذه الرحلة.';

  @override
  String get discountFromTeam => 'خصمك من فريق نوينا';

  @override
  String get youPayCash => 'تدفع نقدًا';

  @override
  String discountStillLeft(String amount) {
    return 'بقي لك خصم $amount للرحلة القادمة.';
  }

  @override
  String get discountAllUsed => 'استعملت خصمك كله.';

  @override
  String yourDiscountIs(String amount) {
    return 'خصمك $amount';
  }

  @override
  String get yourDiscountWhat => 'نطبّقه وحدنا على رحلتك القادمة. لا يصير نقدًا ولا ينتقل إلى غيرك.';

  @override
  String get youTakeCash => 'تستلم نقدًا';

  @override
  String get weAddToBalance => 'نضيف إلى رصيدك';

  @override
  String takeNoCash(String name) {
    return 'لا تأخذ نقدًا من $name';
  }

  @override
  String get discountToBalance => 'خصم الزبون، إلى رصيدك';

  @override
  String get commissionOfWhole => 'عمولتنا من السعر كله';

  @override
  String get doneWithoutCash => 'انتهت، لا نقد فيها';

  @override
  String get addedToBalance => 'أضفنا إلى رصيدك';

  @override
  String get lineOfDiscount => 'خصم زبون أضفناه لك';

  @override
  String get lineOfRefund => 'أعدناه إلى زبون';

  @override
  String get lineOfRefundBack => 'أعدناه إليك';

  @override
  String lineAboutRide(String number) {
    return 'رحلة $number';
  }

  @override
  String lineAboutComplaint(String number, String ride) {
    return 'شكوى $number، رحلة $ride';
  }

  @override
  String get openTheComplaint => 'افتح الشكوى';

  @override
  String get discountsOfCustomers => 'خصومات زبائن أضفناها لك';

  @override
  String cashShouldBe(String amount) {
    return 'المطلوب نقدًا $amount';
  }

  @override
  String get otherThanCash => 'كتب الكابتن مبلغًا غير الذي كان عليك نقدًا.';

  @override
  String withoutCash(String name) {
    return 'مع $name، لا تأخذ نقدًا';
  }

  @override
  String get tomorrow => 'غد';

  @override
  String get whatHappenedThere => 'ماذا حدث؟';

  @override
  String get howMuchPaidCaptain => 'كم دفعت للكابتن؟';

  @override
  String get receivedInCash => 'استلمت نقدًا';

  @override
  String get wordsStayHere => 'ما كتبته محفوظ على هذا الهاتف. أرسله حين تعود الشبكة.';

  @override
  String get stepAskedCustomer => 'سألنا الزبون';

  @override
  String get caseNotHere => 'لم تصل هذه الصفحة إلى هاتفك بعد.';

  @override
  String problemOfYours(String number) {
    return 'مشكلتك $number';
  }

  @override
  String get stepProblemArrived => 'وصلت مشكلتك';

  @override
  String get weLookAtProblem => 'نراجع مشكلتك';

  @override
  String get untilHour => 'إلى';

  @override
  String customerWroteUs(String kind) {
    return 'كتب لنا الزبون: $kind';
  }

  @override
  String get nothingWasDueSoWrite =>
      'لم يكن عليك أن تدفع شيئًا. اكتب المبلغ الذي دفعته، أو ارجع واختر مشكلة أخرى.';

  @override
  String get shownAsKept => 'هذا آخر ما وصل إلى هاتفك.';

  @override
  String get keepChat => 'محادثتك مع الكابتن';

  @override
  String get keepChatFor => '30 يومًا، ثم تُمحى';

  @override
  String priceLessDiscount(String price, String discount) {
    return 'السعر $price، وخصمك منه $discount';
  }

  @override
  String get complaintWord => 'الشكوى';

  @override
  String restOfCash(String amount) {
    return 'بقي $amount من المطلوب نقدًا.';
  }

  @override
  String complaintAnsweredNotice(String number) {
    return 'وصل جوابنا عن شكواك $number.';
  }

  @override
  String get deleteAccount => 'احذف حسابي';

  @override
  String get deleteAccountQuestion => 'تحذف حسابك؟';

  @override
  String get cannotDeleteNow => 'لا يمكن الحذف الآن';

  @override
  String weReturnFirst(String amount) {
    return 'نعيد إليك $amount أولًا';
  }

  @override
  String get fetchItFirst =>
      'تعال إلى مكتبنا وخذها نقدًا، وأكّد على هاتفك أنك استلمتها. ثم ارجع إلى هنا واحذف حسابك.';

  @override
  String get balanceOnly => 'رصيدك';

  @override
  String get comesBackInCash => 'يعود إليك نقدًا';

  @override
  String get giftsNoCash => 'هدايا نوينا، لا تصير نقدًا';

  @override
  String get tooSmallForCash => 'أقل من 10 ليرات، لا نردّه نقدًا';

  @override
  String get officeHours => 'الدوام';

  @override
  String get iWillComeBy => 'فهمت، سأمرّ على المكتب';

  @override
  String get rideStillOn => 'رحلتك ما زالت جارية. احذف حسابك بعد أن تصل.';

  @override
  String get rideStillOnCaptain => 'رحلتك ما زالت جارية. احذف حسابك بعد أن تنتهي.';

  @override
  String get openTheRide => 'افتح الرحلة';

  @override
  String get alarmStillOpen => 'طلبك للمساعدة ما زال مفتوحًا. أنهه أولًا، ثم احذف حسابك.';

  @override
  String get amountWaits => 'عندك مبلغ ينتظر التأكيد. أجب عنه أولًا.';

  @override
  String get openTheAmount => 'افتح المبلغ';

  @override
  String get amountUnderReview => 'نراجع الآن مبلغًا يخصّ حسابك. جرّب بعد أن يصلك جوابنا.';

  @override
  String lastRideRecent(String day, int days, String until) {
    String _temp0 = intl.Intl.pluralLogic(
      days,
      locale: localeName,
      other: '$days يوم',
      many: '$days يومًا',
      few: '$days أيام',
      two: 'يومين',
      one: 'يوم واحد',
    );
    return 'كانت آخر رحلة لك $day، وقد يكتب لنا زبون عنها خلال $_temp0. تستطيع الحذف ابتداءً من $until.';
  }

  @override
  String get somethingToFinish => 'ننهي الآن أمرًا يخصّ رحلتك الأخيرة. جرّب بعد قليل.';

  @override
  String somethingToFinishUntil(String until) {
    return 'ننهي الآن أمرًا يخصّ رحلتك الأخيرة. تستطيع الحذف ابتداءً من $until.';
  }

  @override
  String ownComplaintOpen(String number) {
    return 'شكواك $number مفتوحة، ونحتاج إليك حتى نجيب.';
  }

  @override
  String complaintOnRide(String number) {
    return 'على رحلتك $number شكوى مفتوحة.';
  }

  @override
  String weAnswerBefore(String when) {
    return 'نجيب عنها قبل $when.';
  }

  @override
  String weAnswerYouBefore(String when) {
    return 'نجيبك قبل $when.';
  }

  @override
  String weDecideBefore(String when) {
    return 'ننتظر جوابك، ثم نقرر قبل $when.';
  }

  @override
  String get weDecideAfterYou => 'ننتظر جوابك، ثم نقرر.';

  @override
  String get weAnswerSoon => 'نجيب عنها في أقرب وقت.';

  @override
  String thenAfter(String when) {
    return 'وتستطيع الحذف ابتداءً من $when، إن أُغلقت.';
  }

  @override
  String get answerTheComplaint => 'أجب عنها';

  @override
  String get deleteWhat =>
      'نحذف اسمك ورقمك وصورتك وأماكنك نهائيًا، ولا نستطيع إعادتها. نحتفظ بوصولات الرحلات بلا اسمك، لأن الكابتن يحتاجها.';

  @override
  String get deleteWhatCaptain =>
      'تتوقف عن العمل معنا، ونحذف اسمك ورقمك ووثائقك وصور سيارتك نهائيًا. نحتفظ بسجل الرحلات والحساب بلا اسمك.';

  @override
  String get onlyThisApp => 'يُحذف حسابك في هذا التطبيق فقط. إن كنت كابتن أيضًا، يبقى حسابك هناك.';

  @override
  String get onlyThisAppCaptain => 'يُحذف حسابك في هذا التطبيق فقط. إن كنت زبونًا أيضًا، يبقى حسابك هناك.';

  @override
  String discountIsLost(String amount) {
    return 'عندك خصم $amount. يضيع مع الحساب.';
  }

  @override
  String giftsAreLost(String amount) {
    return 'عندك من هدايا نوينا $amount. تضيع مع الحساب.';
  }

  @override
  String restIsLost(String amount) {
    return 'يبقى لك $amount من نقودك. نردّ النقود بالعشرات فقط، فتضيع مع الحساب.';
  }

  @override
  String debtStays(String amount) {
    return 'عليك $amount لنوينا. ادفعها عند أي وكيل. وإن حذفت قبلها، تبقى مسجلة عندنا بلا اسمك.';
  }

  @override
  String get suspensionStays => 'حسابك موقوف. نحفظ علامة لا تُقرأ من رقمك لمدة سنة، فيبقى موقوفًا إن عدت به.';

  @override
  String get suspensionStaysCaptain =>
      'حسابك موقوف. نحفظ علامة لا تُقرأ من رقمك لمدة سنة، ويرى فريقنا السبب إن عدت به.';

  @override
  String get deletionUnsureTitle => 'لا نعرف هل حُذف حسابك';

  @override
  String get deletionUnsure =>
      'انقطع الاتصال قبل أن يصل الجواب إلى هاتفك. ربما حُذف حسابك. حين يعود الإنترنت، اضغط «احذف حسابي» مرة أخرى لتتأكد.';

  @override
  String get keepAccount => 'لا، أبقِه';

  @override
  String get accountGone => 'حُذف حسابك';

  @override
  String get goneCustomer => 'محونا اسمك ورقمك وصورتك وأماكنك. إن عدت يومًا، تبدأ حسابًا جديدًا.';

  @override
  String get goneSuspended => 'محونا اسمك ورقمك وصورتك وأماكنك. وبقي الإيقاف سنة على هذا الرقم.';

  @override
  String get goneCaptain => 'محونا اسمك ورقمك ووثائقك. شكرًا لكل رحلة معنا.';

  @override
  String get weSuspendedYou => 'أوقفنا حسابك';

  @override
  String get weSuspendedYouWhat => 'لا تستطيع طلب رحلة الآن. زر الطوارئ يبقى معك دائمًا.';

  @override
  String get reasonOfTeam => 'السبب، كما كتبه فريق نوينا';

  @override
  String get howItComesBack => 'ليعود حسابك، اتصل بنا أو اكتب لنا، ونتفق على ما بقي. وإن رأيت خطأ، قل لنا.';

  @override
  String get cannotOrderSuspended => 'أوقفنا حسابك. اتصل بنا أو اكتب لنا لتعرف السبب.';

  @override
  String get keepComplaint => 'إن كانت لها شكوى';

  @override
  String get keepComplaintFor => '90 يومًا بعد إغلاقها';

  @override
  String get keepCalls => 'المكالمات';

  @override
  String get keepCallsFor => 'لا نسجّلها أبدًا';

  @override
  String get keepPhone => 'جهازك';

  @override
  String get keepPhoneFor => 'نعرف إن دخلت منه حسابات كثيرة';

  @override
  String get keepCode => 'رمز الدخول ورقمك معه';

  @override
  String get keepCodeFor => 'يومان، ثم يُمحيان';

  @override
  String get keepAfter => 'بعد حذف الحساب';

  @override
  String get keepAfterFor => 'الرحلات بلا اسمك';

  @override
  String get keepAfterSuspended => 'إن حذفت حسابًا موقوفًا';

  @override
  String get keepAfterSuspendedFor => 'يبقى رقمك موقوفًا سنة';

  @override
  String get agreeAgain => 'نحتاج موافقتك من جديد';

  @override
  String get agreeAgainWhat =>
      'أضفنا كم يومًا نحفظ محادثاتك وشكاواك، وماذا يبقى عندنا إن حذفت حسابك. اقرأ، ثم اضغط «أوافق». وإن ضغطت «لاحقًا»، نسألك حين تفتح التطبيق مرة أخرى.';

  @override
  String get iAgree => 'أوافق';

  @override
  String get askMeLater => 'لاحقًا';

  @override
  String get callThem => 'اتصل';

  @override
  String get callAgain => 'أعد الاتصال';

  @override
  String get callOverNawaina => 'مكالمة عبر نوينا';

  @override
  String get captainCalls => 'مكالمة واردة من الكابتن';

  @override
  String get customerCalls => 'مكالمة واردة من الزبون';

  @override
  String get callEnded => 'انتهت المكالمة';

  @override
  String get callFailed => 'لم تتم المكالمة';

  @override
  String callWith(String name) {
    return 'مكالمة، $name';
  }

  @override
  String get callGoesOut => 'جارٍ الاتصال…';

  @override
  String get callRingsThere => 'يرن الآن…';

  @override
  String get callVoiceComes => 'جارٍ توصيل الصوت…';

  @override
  String get callEndedByOrdinary => 'وردت مكالمة هاتفية عادية.';

  @override
  String get callWeak => 'الاتصال ضعيف';

  @override
  String get callConnectsAgain => 'جارٍ إعادة الاتصال…';

  @override
  String get callNoAnswer => 'لا يوجد رد';

  @override
  String get callNoAnswerWhat => 'أعد الاتصال بعد قليل أو أرسل رسالة.';

  @override
  String callNotReached(String name) {
    return 'تعذّر الوصول إلى $name';
  }

  @override
  String get callNotReachedWhat =>
      'قد يكون الهاتف بلا إنترنت أو التطبيق مغلقًا. اترك رسالة، وستظهر عند فتح التطبيق.';

  @override
  String get callCut => 'انقطع الاتصال';

  @override
  String get callCutWhat => 'تعذّرت إعادة الاتصال. تحقق من الإنترنت ثم أعد المحاولة.';

  @override
  String callMeetsAt(String place) {
    return 'نقطة الالتقاء: $place';
  }

  @override
  String get callHidesFromCaptain => 'لا يظهر رقمك للكابتن.';

  @override
  String get callHidesFromCustomer => 'لا يظهر رقمك للزبون.';

  @override
  String teamPassesOn(String name) {
    return 'يوصل فريق نوينا رسالتك إلى $name.';
  }

  @override
  String get writeInstead => 'أرسل رسالة';

  @override
  String get closeCall => 'إغلاق';

  @override
  String get muteVoice => 'كتم الصوت';

  @override
  String get loudspeaker => 'مكبر الصوت';

  @override
  String get endCall => 'إنهاء';

  @override
  String get refuseCall => 'رفض';

  @override
  String get messageInstead => 'رسالة';

  @override
  String get takeCall => 'رد';

  @override
  String get noNetCall => 'لا يوجد اتصال بالإنترنت';

  @override
  String noNetCallWhat(String name) {
    return 'تحتاج مكالمات نوينا إلى الإنترنت. اتصل بفريق نوينا مكالمة عادية، ويوصل رسالتك إلى $name.';
  }

  @override
  String get noNetCallNoPhone => 'تحتاج مكالمات نوينا إلى الإنترنت. أعد المحاولة حين يعود الاتصال.';

  @override
  String get notNow => 'ليس الآن';

  @override
  String get allowMicrophone => 'اسمح باستخدام الميكروفون';

  @override
  String get allowMicrophoneWhat =>
      'لن يصل صوتك في المكالمة قبل أن تسمح لنوينا باستخدام الميكروفون. فعّله من إعدادات الهاتف.';

  @override
  String get callsNotRecorded => 'لا نسجّل المكالمات. نحفظ وقتها ومدتها فقط.';

  @override
  String missedCall(String name, String time) {
    return 'مكالمة فائتة من $name، $time.';
  }

  @override
  String get waitingWord => 'الانتظار';

  @override
  String penaltyForCaptains(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count تعويض لكباتن',
      many: '$count تعويضًا لكباتن',
      few: '$count تعويضات لكباتن',
      two: 'تعويضان لكباتن',
      one: 'تعويض لكابتن سابق',
    );
    return '$_temp0';
  }

  @override
  String get priceNow => 'السعر الآن';

  @override
  String dueForRide(String price) {
    return '$price للرحلة';
  }

  @override
  String get dueWholeCar => 'للسيارة كلها';

  @override
  String dueWholeCarFurther(String price, String point, String further, String far) {
    return 'للسيارة كلها: $price إلى $point، و$further لـ $far أبعد';
  }

  @override
  String dueWholeCarFurtherBack(String price, String point, String further, String far) {
    return 'للسيارة كلها: $price من $point، و$further لـ $far أبعد';
  }

  @override
  String duePenalty(String amount, int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'عن $count تعويض لكباتن',
      many: 'عن $count تعويضًا لكباتن',
      few: 'عن $count تعويضات لكباتن',
      two: 'عن تعويضين لكباتن',
      one: 'تعويض لكابتن سابق',
    );
    return '، و$amount $_temp0';
  }

  @override
  String dueDiscount(String amount) {
    return '، ناقص خصمك $amount';
  }

  @override
  String get whenDearer => 'متى يزيد السعر؟';

  @override
  String get ruleWaits => 'إن انتظرك الكابتن';

  @override
  String ruleWaitsWhat(String minutes, String amount, String most) {
    return '$minutes مجانًا، ثم $amount كل دقيقتين. لا يزيد الانتظار عن $most.';
  }

  @override
  String ruleWaitsEach(String minutes, String amount, String most) {
    return '$minutes مجانًا، ثم $amount كل دقيقة. لا يزيد الانتظار عن $most.';
  }

  @override
  String get ruleCancels => 'إن ألغيت متأخرًا';

  @override
  String ruleCancelsWhat(String minutes, String amount) {
    return 'الإلغاء مجاني خلال $minutes بعد القبول. بعدها تدفع $amount للكابتن، إلا إن تأخر عن موعده أو لم يقترب منك.';
  }

  @override
  String ruleCancelsAtOnce(String amount) {
    return 'الإلغاء بعد القبول يكلّفك $amount للكابتن، إلا إن تأخر عن موعده أو لم يقترب منك.';
  }

  @override
  String get ruleNobody => 'إن لم يجدك الكابتن';

  @override
  String ruleNobodyWhat(String minutes, String amount) {
    return 'بعد $minutes يستطيع أن يذهب، وتدفع له $amount.';
  }

  @override
  String get ruleDestination => 'إن غيّرت الوجهة';

  @override
  String get ruleDestinationWhat => 'ترى السعر الجديد قبل أن توافق.';

  @override
  String get ruleDestinationRoad => 'ترى السعر الجديد قبل أن توافق، ولا ينقص السعر على هذا الطريق.';

  @override
  String get ruleGetsOut => 'إن نزلت قبل وجهتك';

  @override
  String ruleGetsOutShort(String city, String part) {
    return 'إن نزلت قبل وجهتك: داخل $city تدفع السعر كاملًا، وعلى الطريق $part.';
  }

  @override
  String get readRuleGetsOut => 'السعر إن نزلت قبل الوجهة';

  @override
  String ruleGetsOutRoad(String part) {
    return 'على الطريق: $part.';
  }

  @override
  String ruleGetsOutIn(String city) {
    return 'داخل $city: السعر كاملًا.';
  }

  @override
  String ruleGetsOutEarly(String city, String amount) {
    return 'قبل الخروج من $city: $amount، أو سعر الطريق المقطوع إن كان أكثر.';
  }

  @override
  String get ruleGetsOutBroken => 'إن تعطلت السيارة لا تدفع شيئًا.';

  @override
  String get partAndHalf => 'سعر الطريق المقطوع ونصف سعر الطريق الباقي';

  @override
  String partAndPercent(String percent) {
    return 'سعر الطريق المقطوع و$percent% من سعر الطريق الباقي';
  }

  @override
  String get partOnly => 'سعر الطريق المقطوع';

  @override
  String get cityAzaz => 'أعزاز';

  @override
  String get cityAleppo => 'حلب';

  @override
  String get sameRoadPrice => 'السعر نفسه. على هذا الطريق لا ينقص السعر بتغيير الوجهة.';

  @override
  String insteadOfRoad(String amount) {
    return 'بدل $amount.';
  }

  @override
  String get wantsOutRoad => 'نسأل الزبون إن كان هذا صحيحًا.';

  @override
  String get gotOutOnTheRoad => 'نزل الزبون قبل الوجهة.';

  @override
  String get ruleNever => 'الزحام والطريق لا يغيّران السعر أبدًا.';

  @override
  String get ruleNeverRoad => 'لا يتغيّر السعر بسبب الزحام أو طريق أطول.';

  @override
  String get freeLeft => 'بقي انتظار مجاني';

  @override
  String get freeOver => 'انتهى الانتظار المجاني';

  @override
  String get waitingAtTop => 'وصل الانتظار إلى أعلاه';

  @override
  String get dearerByWaiting => 'زاد بسبب الانتظار';

  @override
  String freeUntilThen(String time, String amount) {
    return 'حتى $time، ثم $amount كل دقيقتين.';
  }

  @override
  String freeUntilThenEach(String time, String amount) {
    return 'حتى $time، ثم $amount كل دقيقة.';
  }

  @override
  String get notMoreNow => 'لن يزيد بعد الآن.';

  @override
  String growsUntil(String amount, String most) {
    return 'يزيد $amount كل دقيقتين، حتى $most.';
  }

  @override
  String growsEachUntil(String amount, String most) {
    return 'يزيد $amount كل دقيقة، حتى $most.';
  }

  @override
  String notMoreThan(String most) {
    return 'لا يزيد عن $most.';
  }

  @override
  String heMayLeaveFree(String name) {
    return 'يستطيع $name أن يذهب، ولا تدفع له شيئًا.';
  }

  @override
  String heMayLeave(String name, String amount) {
    return 'يستطيع $name أن يذهب، وتدفع له $amount.';
  }

  @override
  String get yoursIfHeSits => 'تأخذه إن ركب.';

  @override
  String get noChargeOffline => 'لا يُحسب الانتظار حتى يعود الإنترنت.';

  @override
  String get noChargeUnsure => 'لا يُحسب الانتظار، لأننا لم نتأكد من مكان سيارتك.';

  @override
  String nameIsLate(String name) {
    return 'تأخر $name عن موعده';
  }

  @override
  String lateAndComes(String time, String now) {
    return 'كان موعده $time، ويصل قرابة $now';
  }

  @override
  String lateWas(String time) {
    return 'كان موعده $time';
  }

  @override
  String get waitsAndCounts => 'الكابتن ما زال ينتظرك، والوقت يُحسب. الرمز محفوظ على هاتفك.';

  @override
  String cancelFreeUntil(String time) {
    return 'الإلغاء مجاني حتى $time';
  }

  @override
  String get cancelFreeLate => 'الإلغاء مجاني لأنه تأخر';

  @override
  String get cancelFreeFar => 'الإلغاء مجاني، لأن السيارة لم تقترب منك.';

  @override
  String get cancelFree => 'الإلغاء مجاني';

  @override
  String cancelCosts(String amount) {
    return 'إن ألغيت الآن تدفع $amount';
  }

  @override
  String cancelCostsTitle(String amount) {
    return 'تدفع $amount إن ألغيت';
  }

  @override
  String cancelLateWhat(String name) {
    return 'تأخر $name عن موعده، فلا تدفع شيئًا.';
  }

  @override
  String cancelFreeWhat(String time) {
    return 'الإلغاء مجاني حتى $time.';
  }

  @override
  String cancelHereCosts(String name) {
    return 'وصل $name وهو ينتظرك.';
  }

  @override
  String cancelWayCosts(String minutes, String name) {
    return 'مضت $minutes و$name في الطريق إليك.';
  }

  @override
  String get heGetsAll => 'يأخذها هو كاملة، وتدفعها نقدًا مع رحلتك القادمة.';

  @override
  String get goOnWithRide => 'أكمل الرحلة';

  @override
  String get noGoOnWithRide => 'لا، أكمل الرحلة';

  @override
  String get cancelNotNow => 'لا يصل الإلغاء الآن';

  @override
  String cancelNotNowHere(String name) {
    return '$name ما زال ينتظرك.';
  }

  @override
  String cancelNotNowWay(String name) {
    return '$name ما زال في الطريق إليك.';
  }

  @override
  String get callToCancel => 'اتصل بنا مكالمة عادية لنلغيها لك.';

  @override
  String callToCancelCosts(String amount) {
    return 'تدفع $amount كالعادة.';
  }

  @override
  String get callTimeCounts => 'نحسب وقت اتصالك.';

  @override
  String get cancelWhenBack => 'ألغِها من هنا حين يعود الإنترنت.';

  @override
  String cancelDearerNow(String amount) {
    return 'مرّ الوقت المجاني، وصار الإلغاء يكلّفك $amount.';
  }

  @override
  String get rideWasCancelled => 'أُلغيت الرحلة';

  @override
  String nameLeftWithoutYou(String name) {
    return 'ذهب $name ولم يجدك';
  }

  @override
  String get minuteByMinute => 'هذا ما حدث، دقيقة بدقيقة.';

  @override
  String get cancelledInTime => 'ألغيتها في وقتها، فلا تدفع شيئًا.';

  @override
  String get cancelledFar => 'لم تقترب السيارة منك، فلا تدفع شيئًا.';

  @override
  String get cancelledByTeam => 'ألغاها فريقنا كما طلبت، ولا تدفع شيئًا.';

  @override
  String stepAccepted(String name) {
    return 'قبل $name رحلتك';
  }

  @override
  String stepCameTo(String place) {
    return 'وصل إلى $place';
  }

  @override
  String get stepCame => 'وصل إلى مكان الالتقاء';

  @override
  String stepWaitedLeft(String minutes) {
    return 'انتظرك $minutes ثم ذهب';
  }

  @override
  String get stepLateFor => 'موعده، ولم يصل';

  @override
  String get stepCancelled => 'ألغيت الرحلة';

  @override
  String stepCancelledJustAfter(String minutes) {
    return 'ألغيتها بعد أكثر من $minutes';
  }

  @override
  String stepCancelledAfter(String minutes) {
    return 'ألغيتها بعد $minutes';
  }

  @override
  String get stepCancelledSoon => 'ألغيتها بعد أقل من دقيقة';

  @override
  String get stepTeamCancelled => 'ألغاها فريق نوينا لك';

  @override
  String penaltyFor(String name) {
    return 'تعويض لـ$name';
  }

  @override
  String get cashWithNext => 'نقدًا، مع رحلتك القادمة';

  @override
  String get youPayWord => 'تدفع';

  @override
  String get nothingOnYou => 'لا شيء عليك';

  @override
  String get heGetsItWhole => 'يصل إليه كاملًا. لا تأخذ نوينا منه شيئًا. تستطيع أن تعترض لاحقًا من الرئيسية.';

  @override
  String get notTrueObject => 'هذا غير صحيح، أعترض';

  @override
  String get nothingLeftOnYou => 'لم يبق عليك شيء.';

  @override
  String penaltyReaches(int count, String amount) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'تصل تعويضات $amount إلى أصحابها.',
      one: 'يصل تعويض $amount إلى صاحبه.',
    );
    return '$_temp0';
  }

  @override
  String get penaltiesOnYou => 'تعويضات عليك';

  @override
  String onePenaltyOnYou(String amount) {
    return 'عليك تعويض $amount';
  }

  @override
  String somePenaltiesOnYou(String amount) {
    return 'عليك تعويضات $amount';
  }

  @override
  String get youPayWithNext => 'تدفعها نقدًا مع رحلتك القادمة';

  @override
  String get talkFirst => 'تكلّم معنا أولًا';

  @override
  String get talkBeforeOrder => 'تكلّم معنا قبل أن تطلب';

  @override
  String unpaidPenalties(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count تعويض لم يُدفع',
      many: '$count تعويضًا لم يُدفع',
      few: '$count تعويضات لم تُدفع',
      two: 'تعويضان لم يُدفعا',
      one: 'تعويض لم يُدفع',
    );
    return '$_temp0';
  }

  @override
  String talkFirstWhat(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count كابتن ذهبوا إليك ولم يصلهم تعويضهم',
      many: '$count كابتنًا ذهبوا إليك ولم يصلهم تعويضهم',
      few: '$count كباتن ذهبوا إليك ولم يصلهم تعويضهم',
      two: 'كابتنان ذهبا إليك ولم يصلهما تعويضهما',
      one: 'كابتن ذهب إليك ولم يصله تعويضه',
    );
    return '$_temp0. نتفق معك في مكالمة، ثم تطلب كالعادة.';
  }

  @override
  String get theSum => 'المجموع';

  @override
  String get cashForCaptains => 'نقدًا، للكباتن';

  @override
  String get oneIsWrong => 'واحد منها غير صحيح؟ افتحه واعترض.';

  @override
  String get writeToUsShort => 'اكتب لنا';

  @override
  String get captainDidNotFind => 'لم يجدك الكابتن';

  @override
  String get lateCancel => 'إلغاء متأخر';

  @override
  String dayAndRide(String day, String number) {
    return '$day، رحلة $number';
  }

  @override
  String get lookAtObjection => 'نراجع اعتراضك';

  @override
  String get doNotPayYet => 'لا تدفعه حتى نجيب.';

  @override
  String doNotPaySoMuch(String amount) {
    return 'لا تدفع $amount حتى نجيب';
  }

  @override
  String get objectionTaken => 'قبلنا اعتراضك';

  @override
  String payNothingOf(String amount) {
    return 'لا تدفع $amount';
  }

  @override
  String get penaltyWaivedByUs => 'ألغينا تعويضًا كان عليك';

  @override
  String get penaltyStays => 'يبقى التعويض';

  @override
  String get collectingNow => 'تدفعه مع رحلتك الجارية. تستطيع أن تعترض بعدها.';

  @override
  String get notCorrect => 'هذا غير صحيح';

  @override
  String get openObjection => 'افتح الاعتراض';

  @override
  String get nothingOwedWhat => 'إن ألغيت متأخرًا أو لم يجدك الكابتن، يظهر المبلغ هنا.';

  @override
  String get objectionWord => 'اعتراض';

  @override
  String get yourObjection => 'اعتراضك';

  @override
  String get whatHappenedQuestion => 'ماذا حدث؟';

  @override
  String get whyThereNotFound => 'كنت في المكان ولم أجده';

  @override
  String get whyElsewhere => 'وقف في مكان آخر';

  @override
  String get whyNoCall => 'لم يتصل بي';

  @override
  String get whyAskedToCancel => 'الكابتن طلب مني أن ألغي';

  @override
  String get whyNotMoving => 'لم يكن يتحرك نحوي';

  @override
  String get whyWasLate => 'تأخر عن موعده';

  @override
  String get writeWhatWeShouldKnow => 'اكتب ما تريد أن نعرفه';

  @override
  String get weSeeAndAsk => 'نرى أين كانت السيارة وكم انتظرت، ونسأل الكابتن.';

  @override
  String get chooseWhy => 'اختر السبب أو اكتبه';

  @override
  String get sendObjection => 'أرسل الاعتراض';

  @override
  String get payNothingUntil => 'لا تدفع شيئًا حتى نجيب.';

  @override
  String get youAreRight => 'معك حق';

  @override
  String andPayNothing(String reason) {
    return '$reason لا تدفع شيئًا.';
  }

  @override
  String andPayWithNext(String reason) {
    return '$reason تدفعه مع رحلتك القادمة.';
  }

  @override
  String youWroteThat(String words) {
    return 'كتبت: «$words»';
  }

  @override
  String weLookAndAsk(String name) {
    return 'نرى أين كانت السيارة ونسأل $name';
  }

  @override
  String get answerBeforeThen => 'نجيبك قبل هذا الموعد';

  @override
  String get answerCame => 'وصلك الجواب';

  @override
  String get nowWord => 'الآن';

  @override
  String rideWithNumber(String number) {
    return 'رحلة $number';
  }

  @override
  String get penaltyWasPaid => 'دفعت هذا التعويض، فلا يمكن الاعتراض عليه الآن. اكتب لفريق نوينا.';

  @override
  String get penaltyIsCollected => 'هذا التعويض على رحلتك الجارية. اعترض بعد أن تنتهي.';

  @override
  String get penaltyIsOver => 'انتهى أمر هذا التعويض. لا تحتاج إلى اعتراض.';

  @override
  String withPenalty(String amount) {
    return 'منها $amount تعويض لكابتن آخر';
  }

  @override
  String promisedFor(String time) {
    return 'موعدك $time';
  }

  @override
  String youAreLate(String time, String name) {
    return 'تأخرت عن موعدك $time. إن ألغى $name الآن فلا تعويض لك.';
  }

  @override
  String nameDidNotCome(String name) {
    return '$name لم يأتِ';
  }

  @override
  String didNameNotCome(String name) {
    return 'لم يأتِ $name؟';
  }

  @override
  String didNotComeTitle(String name) {
    return 'لم يأتِ $name';
  }

  @override
  String waitFirst(String minutes) {
    return 'انتظر $minutes أولًا، واتصل قبل أن تذهب.';
  }

  @override
  String weRecordPenalty(String amount, String name) {
    return 'نسجّل لك تعويض $amount. يدخل رصيدك حين يدفعه $name مع رحلة قادمة، وقد يتأخر.';
  }

  @override
  String get leaveWithoutPenalty => 'تستطيع أن تذهب، ولا يؤثر هذا عليك.';

  @override
  String get ifHeComes => 'إن انتظرت وركب، تأخذ ثمن الانتظار.';

  @override
  String ifHeComesNow(String amount) {
    return 'إن انتظرت وركب، تأخذ ثمن الانتظار، وهو $amount الآن.';
  }

  @override
  String callName(String name) {
    return 'اتصل بـ$name';
  }

  @override
  String ofItWaiting(String amount) {
    return 'منها $amount بسبب الانتظار.';
  }

  @override
  String get inYourHand => 'في يدك';

  @override
  String get inYourBalance => 'رصيدك';

  @override
  String get discountOfCustomer => 'خصم الزبون';

  @override
  String get penaltyOfOther => 'تعويض لكابتن آخر';

  @override
  String get weMovePenalty => 'ننقل التعويض لصاحبه';

  @override
  String ourCommissionFrom(String amount) {
    return 'عمولتنا من $amount';
  }

  @override
  String get staysForYou => 'يبقى لك';

  @override
  String onlyThePrice(String amount) {
    return 'السعر فقط، $amount';
  }

  @override
  String onlyThePriceWhat(String name) {
    return 'يبقى التعويض على $name، ولا ينقص رصيدك بسببه';
  }

  @override
  String get anotherAmount => 'مبلغ غير ذلك';

  @override
  String get anotherAmountWhat => 'اكتبه ونراجعه معك';

  @override
  String get weSawYouThere => 'سجّلنا أنك كنت هناك. لا يؤثر هذا عليك.';

  @override
  String get youAccepted => 'قبلت الرحلة';

  @override
  String youCameTo(String place) {
    return 'وصلت إلى $place';
  }

  @override
  String get youCame => 'وصلت إلى مكان الالتقاء';

  @override
  String youWaited(String minutes) {
    return 'انتظرت $minutes';
  }

  @override
  String youWaitedCalled(String minutes, int times) {
    String _temp0 = intl.Intl.pluralLogic(
      times,
      locale: localeName,
      other: '$times مرة',
      many: '$times مرة',
      few: '$times مرات',
      two: 'مرتين',
      one: 'مرة',
    );
    return 'انتظرت $minutes واتصلت $_temp0';
  }

  @override
  String get yourTimePassed => 'موعدك، ولم تصل';

  @override
  String nameCancelledIt(String name) {
    return 'ألغى $name';
  }

  @override
  String nameCancelledOnWay(String name) {
    return 'ألغى $name وأنت في الطريق';
  }

  @override
  String nameCancelledHere(String name) {
    return 'ألغى $name وأنت تنتظره';
  }

  @override
  String nameCancelledAfter(String name, String minutes) {
    return 'ألغى $name بعد $minutes';
  }

  @override
  String teamCancelledForHim(String name) {
    return 'ألغاها فريقنا، لأن $name اتصل بنا';
  }

  @override
  String get penaltyRecorded => 'تعويض مسجّل لك';

  @override
  String get notPaidYet => 'لم يُدفع بعد';

  @override
  String get penaltyWord => 'تعويض';

  @override
  String get noPenaltyLate => 'لا شيء، لأن الموعد مضى';

  @override
  String get noPenaltyInTime => 'لا شيء، الإلغاء في وقته';

  @override
  String get noPenaltyFar => 'لا شيء، لأن السيارة لم تقترب';

  @override
  String get noPenaltyLateThere => 'لا تعويض، لأنك وصلت بعد موعدك.';

  @override
  String get noPenaltyUnheard => 'لا تعويض، لأن وصولك لم يبلغنا في وقته.';

  @override
  String get noPenaltyPlace => 'لا تعويض، لأننا لم نستطع التأكد من مكان السيارة.';

  @override
  String get penaltyWhenOnline => 'نخبرك بالتعويض حين يعود الإنترنت.';

  @override
  String get nothingHere => 'لا شيء';

  @override
  String comesWhenPaid(String name) {
    return 'يدخل رصيدك كاملًا، بلا عمولة، حين يدفعه $name مع رحلته القادمة. لا نعرف متى، وقد لا يعود.';
  }

  @override
  String penaltyCame(String amount) {
    return 'وصلك تعويض $amount';
  }

  @override
  String penaltyCameWhat(String number) {
    return 'كاملًا، عن رحلة $number';
  }

  @override
  String nameObjects(String name) {
    return '$name يعترض على تعويضك';
  }

  @override
  String nameObjectsWhat(String time) {
    return 'نراجعه ونخبرك قبل $time. قد نسألك سؤالًا.';
  }

  @override
  String get nameObjectsLate => 'نراجعه ونخبرك قريبًا.';

  @override
  String penaltyIsRecorded(String amount) {
    return 'تعويض $amount مسجّل لك';
  }

  @override
  String penaltiesRecorded(String amount) {
    return 'تعويضات $amount مسجّلة لك';
  }

  @override
  String get comesWhenItIsPaid => 'يدخل رصيدك حين يُدفع';

  @override
  String penaltyDoesNotCome(String number) {
    return 'لن يصلك تعويض رحلة $number';
  }

  @override
  String weTookObjection(String name, String reason) {
    return 'قبلنا اعتراض $name: $reason لم نخصم منك شيئًا.';
  }

  @override
  String weWaivedIt(String reason) {
    return '$reason لم نخصم منك شيئًا.';
  }

  @override
  String penaltyStaysYours(String number) {
    return 'بقي تعويض رحلة $number لك';
  }

  @override
  String get penaltiesNotPaid => 'تعويضات لم تُدفع بعد';

  @override
  String nameAndRide(String name, String number) {
    return '$name، رحلة $number';
  }

  @override
  String get comesWhenHePays => 'يدخل رصيدك حين يدفعه';

  @override
  String weLookAtHis(String name) {
    return 'نراجع اعتراض $name';
  }

  @override
  String get linePenaltyOut => 'تعويض نقلناه إلى كابتن آخر';

  @override
  String get linePenaltyIn => 'تعويض رحلة أُلغيت';

  @override
  String penaltiesAreLost(String amount) {
    return 'تعويضاتك التي لم تُدفع تضيع، وهي $amount.';
  }

  @override
  String askAboutPenalty(String number) {
    return 'نسألك عن تعويض رحلة $number';
  }

  @override
  String get whatHappenedOnWay => 'ماذا حدث في الطريق إليه؟';

  @override
  String get whatHappenedAtPickup => 'ماذا حدث عند مكان الالتقاء؟';

  @override
  String hearYouPenalty(String name) {
    return 'كتب لنا $name اعتراضًا على هذا التعويض. نريد أن نسمعك قبل أن نقرر.';
  }

  @override
  String minutesAlone(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count دقيقة',
      many: '$count دقيقة',
      few: '$count دقائق',
      two: 'دقيقتان',
      one: 'دقيقة واحدة',
    );
    return '$_temp0';
  }

  @override
  String get objectedNotCounted => 'نراجع اعتراضك، لا يُحسب الآن';

  @override
  String get youPayNothing => 'لا تدفع شيئًا.';

  @override
  String get penaltyPaidTitle => 'دفعت هذا التعويض';

  @override
  String get nothingLeftOfIt => 'لم يبق عليك شيء منه.';

  @override
  String cancelOnWay(String name) {
    return '$name في الطريق إليك.';
  }

  @override
  String penaltyOfRide(String amount) {
    return 'تعويض $amount على هذه الرحلة';
  }

  @override
  String withOwnPenalty(String amount) {
    return 'منها $amount تعويضك من رحلة سابقة';
  }

  @override
  String get ownPenalty => 'تعويضك من رحلة سابقة';

  @override
  String get onlyNothing => 'لا شيء، لم يدفع التعويض';
}
