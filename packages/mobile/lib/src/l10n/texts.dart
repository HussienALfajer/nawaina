import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';
import 'package:material_ui/material_ui.dart' show GlobalMaterialLocalizations;
import 'package:intl/intl.dart' as intl;

import 'texts_ar.dart';

// ignore_for_file: type=lint

/// Callers can lookup localized strings with an instance of Texts
/// returned by `Texts.of(context)`.
///
/// Applications need to include `Texts.delegate()` in their app's
/// `localizationDelegates` list, and the locales they support in the app's
/// `supportedLocales` list. For example:
///
/// ```dart
/// import 'l10n/texts.dart';
///
/// return MaterialApp(
///   localizationsDelegates: Texts.localizationsDelegates,
///   supportedLocales: Texts.supportedLocales,
///   home: MyApplicationHome(),
/// );
/// ```
///
/// ## Update pubspec.yaml
///
/// Please make sure to update your pubspec.yaml to include the following
/// packages:
///
/// ```yaml
/// dependencies:
///   # Internationalization support.
///   flutter_localizations:
///     sdk: flutter
///   intl: any # Use the pinned version from flutter_localizations
///
///   # Rest of dependencies
/// ```
///
/// ## iOS Applications
///
/// iOS applications define key application metadata, including supported
/// locales, in an Info.plist file that is built into the application bundle.
/// To configure the locales supported by your app, you’ll need to edit this
/// file.
///
/// First, open your project’s ios/Runner.xcworkspace Xcode workspace file.
/// Then, in the Project Navigator, open the Info.plist file under the Runner
/// project’s Runner folder.
///
/// Next, select the Information Property List item, select Add Item from the
/// Editor menu, then select Localizations from the pop-up menu.
///
/// Select and expand the newly-created Localizations item then, for each
/// locale your application supports, add a new item and select the locale
/// you wish to add from the pop-up menu in the Value field. This list should
/// be consistent with the languages listed in the Texts.supportedLocales
/// property.
abstract class Texts {
  Texts(String locale) : localeName = intl.Intl.canonicalizedLocale(locale.toString());

  final String localeName;

  static Texts of(BuildContext context) {
    return Localizations.of<Texts>(context, Texts)!;
  }

  static const LocalizationsDelegate<Texts> delegate = _TextsDelegate();

  /// A list of this localizations delegate along with the default localizations
  /// delegates.
  ///
  /// Returns a list of localizations delegates containing this delegate along with
  /// GlobalMaterialLocalizations.delegates.
  ///
  /// Additional delegates can be added by appending to this list in
  /// MaterialApp. This list does not have to be used at all if a custom list
  /// of delegates is preferred or required.
  static const List<LocalizationsDelegate<dynamic>> localizationsDelegates = <LocalizationsDelegate<dynamic>>[
    delegate,
    ...GlobalMaterialLocalizations.delegates,
  ];

  /// A list of this localizations delegate's supported locales.
  static const List<Locale> supportedLocales = <Locale>[Locale('ar')];

  /// No description provided for @customer.
  ///
  /// In ar, this message translates to:
  /// **'نوينا'**
  String get customer;

  /// No description provided for @captain.
  ///
  /// In ar, this message translates to:
  /// **'نوينا كابتن'**
  String get captain;

  /// No description provided for @signedOutByOtherPhone.
  ///
  /// In ar, this message translates to:
  /// **'دخلت من هاتف آخر، فخرجنا من هنا.'**
  String get signedOutByOtherPhone;

  /// No description provided for @signedOut.
  ///
  /// In ar, this message translates to:
  /// **'انتهى دخولك. ادخل من جديد.'**
  String get signedOut;

  /// No description provided for @back.
  ///
  /// In ar, this message translates to:
  /// **'رجوع'**
  String get back;

  /// No description provided for @captainMark.
  ///
  /// In ar, this message translates to:
  /// **'كابتن'**
  String get captainMark;

  /// No description provided for @welcome.
  ///
  /// In ar, this message translates to:
  /// **'أهلًا بك'**
  String get welcome;

  /// No description provided for @welcomeCaptain.
  ///
  /// In ar, this message translates to:
  /// **'أهلًا بك كابتن'**
  String get welcomeCaptain;

  /// No description provided for @writeNumber.
  ///
  /// In ar, this message translates to:
  /// **'اكتب رقم هاتفك لنرسل إليه رمز الدخول.'**
  String get writeNumber;

  /// No description provided for @phoneNumber.
  ///
  /// In ar, this message translates to:
  /// **'رقم الهاتف'**
  String get phoneNumber;

  /// No description provided for @changeCountry.
  ///
  /// In ar, this message translates to:
  /// **'الدولة {country} {code}، غيّرها'**
  String changeCountry(String country, String code);

  /// No description provided for @countryNow.
  ///
  /// In ar, this message translates to:
  /// **'{country} {code}. اضغط الرمز لتغيّر الدولة.'**
  String countryNow(String country, String code);

  /// No description provided for @digitsMissing.
  ///
  /// In ar, this message translates to:
  /// **'{count, plural, =1{بقي رقم واحد} =2{بقي رقمان} few{بقي {count} أرقام} many{بقي {count} رقمًا} other{بقي {count} رقم}}. تكتبه بالصفر أو بدونه.'**
  String digitsMissing(int count);

  /// No description provided for @completeNumber.
  ///
  /// In ar, this message translates to:
  /// **'أكمل الرقم.'**
  String get completeNumber;

  /// No description provided for @completeNumberZero.
  ///
  /// In ar, this message translates to:
  /// **'أكمل الرقم. تكتبه بالصفر أو بدونه.'**
  String get completeNumberZero;

  /// No description provided for @sendTo.
  ///
  /// In ar, this message translates to:
  /// **'نرسل رسالة إلى {number}'**
  String sendTo(String number);

  /// No description provided for @isItYours.
  ///
  /// In ar, this message translates to:
  /// **'{country}. تأكد أنه رقمك.'**
  String isItYours(String country);

  /// No description provided for @tooLong.
  ///
  /// In ar, this message translates to:
  /// **'الرقم أطول من أرقام {country}. {count, plural, =1{احذف رقمًا واحدًا} =2{احذف رقمين} few{احذف {count} أرقام} many{احذف {count} رقمًا} other{احذف {count} رقم}}.'**
  String tooLong(String country, int count);

  /// No description provided for @unknownRange.
  ///
  /// In ar, this message translates to:
  /// **'لا نعرف أرقام جوال في {country} تبدأ بـ {digits}. راجع أول الرقم.'**
  String unknownRange(String country, String digits);

  /// No description provided for @sendCode.
  ///
  /// In ar, this message translates to:
  /// **'أرسل الرمز'**
  String get sendCode;

  /// No description provided for @sendCodeAnyway.
  ///
  /// In ar, this message translates to:
  /// **'الرقم صحيح، أرسل الرمز'**
  String get sendCodeAnyway;

  /// No description provided for @numberFirst.
  ///
  /// In ar, this message translates to:
  /// **'اكتب رقمك أولًا'**
  String get numberFirst;

  /// No description provided for @numberIncomplete.
  ///
  /// In ar, this message translates to:
  /// **'أكمل رقمك أولًا'**
  String get numberIncomplete;

  /// No description provided for @numberWrong.
  ///
  /// In ar, this message translates to:
  /// **'راجع الرقم أولًا'**
  String get numberWrong;

  /// No description provided for @tooManyMessages.
  ///
  /// In ar, this message translates to:
  /// **'أرسلنا اليوم كل الرسائل المسموحة لهذا الرقم. جرّب غدًا.'**
  String get tooManyMessages;

  /// No description provided for @noMessagesNow.
  ///
  /// In ar, this message translates to:
  /// **'لا نستطيع إرسال رمز الآن. جرّب بعد ساعة.'**
  String get noMessagesNow;

  /// No description provided for @notCaptain.
  ///
  /// In ar, this message translates to:
  /// **'هذا الرقم ليس لكابتن في نوينا. تأكد منه، أو اتصل بنا.'**
  String get notCaptain;

  /// No description provided for @chooseCountry.
  ///
  /// In ar, this message translates to:
  /// **'اختر الدولة'**
  String get chooseCountry;

  /// No description provided for @countryNameOrCode.
  ///
  /// In ar, this message translates to:
  /// **'اسم الدولة أو رمزها'**
  String get countryNameOrCode;

  /// No description provided for @noSuchCountry.
  ///
  /// In ar, this message translates to:
  /// **'لا توجد دولة بهذا الاسم. جرّب الرمز، مثل 963.'**
  String get noSuchCountry;

  /// No description provided for @becomeCaptain.
  ///
  /// In ar, this message translates to:
  /// **'كيف أصير كابتنًا في نوينا؟'**
  String get becomeCaptain;

  /// No description provided for @joinTitle.
  ///
  /// In ar, this message translates to:
  /// **'كن كابتنًا معنا'**
  String get joinTitle;

  /// No description provided for @joinPapers.
  ///
  /// In ar, this message translates to:
  /// **'جهّز هذه الأوراق، ثم اكتب رقمك وصوّرها من هاتفك:'**
  String get joinPapers;

  /// No description provided for @joinIdentity.
  ///
  /// In ar, this message translates to:
  /// **'هويتك ورخصة قيادتك'**
  String get joinIdentity;

  /// No description provided for @joinRecord.
  ///
  /// In ar, this message translates to:
  /// **'ورقة «لا حكم عليه» حديثة'**
  String get joinRecord;

  /// No description provided for @joinCar.
  ///
  /// In ar, this message translates to:
  /// **'أوراق السيارة وتأمينها وصور لها'**
  String get joinCar;

  /// No description provided for @joinOwner.
  ///
  /// In ar, this message translates to:
  /// **'إن لم تكن باسمك: موافقة صاحبها وهويته'**
  String get joinOwner;

  /// No description provided for @joinThen.
  ///
  /// In ar, this message translates to:
  /// **'نراجعها ونقابلك ونفحص السيارة، ثم نفتح حسابك.'**
  String get joinThen;

  /// No description provided for @writeMyNumber.
  ///
  /// In ar, this message translates to:
  /// **'أكتب رقمي'**
  String get writeMyNumber;

  /// No description provided for @ratherCall.
  ///
  /// In ar, this message translates to:
  /// **'أفضّل أن أتصل'**
  String get ratherCall;

  /// No description provided for @joiningClosed.
  ///
  /// In ar, this message translates to:
  /// **'لم نفتح باب الانضمام بعد. نراك قريبًا.'**
  String get joiningClosed;

  /// No description provided for @joining.
  ///
  /// In ar, this message translates to:
  /// **'انضم إلى نوينا'**
  String get joining;

  /// No description provided for @joiningWhat.
  ///
  /// In ar, this message translates to:
  /// **'هذا الرقم ليس لكابتن بعد. نفتح لك حسابًا في 4 خطوات:'**
  String get joiningWhat;

  /// No description provided for @stepPhotograph.
  ///
  /// In ar, this message translates to:
  /// **'تصوّر أوراقك من هنا'**
  String get stepPhotograph;

  /// No description provided for @stepPhotographWhat.
  ///
  /// In ar, this message translates to:
  /// **'تكمل متى شئت، وما أرسلته يبقى محفوظًا'**
  String get stepPhotographWhat;

  /// No description provided for @stepReview.
  ///
  /// In ar, this message translates to:
  /// **'نراجعها'**
  String get stepReview;

  /// No description provided for @stepReviewWhat.
  ///
  /// In ar, this message translates to:
  /// **'تجد الجواب هنا'**
  String get stepReviewWhat;

  /// No description provided for @stepMeet.
  ///
  /// In ar, this message translates to:
  /// **'نقابلك ونفحص السيارة'**
  String get stepMeet;

  /// No description provided for @stepMeetWhat.
  ///
  /// In ar, this message translates to:
  /// **'وتوقّع الاتفاق في الموعد نفسه'**
  String get stepMeetWhat;

  /// No description provided for @stepBegin.
  ///
  /// In ar, this message translates to:
  /// **'تبدأ العمل'**
  String get stepBegin;

  /// No description provided for @joiningAgrees.
  ///
  /// In ar, this message translates to:
  /// **'حين تبدأ الطلب، توافق أن تحفظ نوينا بياناتك وصور أوراقك لتراجع طلبك.'**
  String get joiningAgrees;

  /// No description provided for @startJoining.
  ///
  /// In ar, this message translates to:
  /// **'ابدأ الطلب'**
  String get startJoining;

  /// No description provided for @wantHelp.
  ///
  /// In ar, this message translates to:
  /// **'أريد من يساعدني'**
  String get wantHelp;

  /// No description provided for @officeHelps.
  ///
  /// In ar, this message translates to:
  /// **'نساعدك في المكتب'**
  String get officeHelps;

  /// No description provided for @officeHelpsWhat.
  ///
  /// In ar, this message translates to:
  /// **'أحضر أوراقك وسيارتك، ونصوّرها نحن بدلًا عنك. وتتابع طلبك من هنا بالرقم نفسه.'**
  String get officeHelpsWhat;

  /// No description provided for @officeOfNawaina.
  ///
  /// In ar, this message translates to:
  /// **'مكتب نوينا'**
  String get officeOfNawaina;

  /// No description provided for @aboutApplicant.
  ///
  /// In ar, this message translates to:
  /// **'عنك'**
  String get aboutApplicant;

  /// No description provided for @whatIsYourName.
  ///
  /// In ar, this message translates to:
  /// **'ما اسمك؟'**
  String get whatIsYourName;

  /// No description provided for @asOnTheIdentity.
  ///
  /// In ar, this message translates to:
  /// **'كما هو مكتوب في الهوية.'**
  String get asOnTheIdentity;

  /// No description provided for @bothNamesFirst.
  ///
  /// In ar, this message translates to:
  /// **'اكتب اسمك وكنيتك'**
  String get bothNamesFirst;

  /// No description provided for @next.
  ///
  /// In ar, this message translates to:
  /// **'التالي'**
  String get next;

  /// No description provided for @yourCar.
  ///
  /// In ar, this message translates to:
  /// **'سيارتك'**
  String get yourCar;

  /// No description provided for @whichCarDoYouDrive.
  ///
  /// In ar, this message translates to:
  /// **'بأي سيارة تعمل؟'**
  String get whichCarDoYouDrive;

  /// No description provided for @yellowTaxi.
  ///
  /// In ar, this message translates to:
  /// **'تكسي أصفر'**
  String get yellowTaxi;

  /// No description provided for @carModelAndYear.
  ///
  /// In ar, this message translates to:
  /// **'النوع وسنة الصنع'**
  String get carModelAndYear;

  /// No description provided for @carModelExample.
  ///
  /// In ar, this message translates to:
  /// **'كيا ريو 2012'**
  String get carModelExample;

  /// No description provided for @carColours.
  ///
  /// In ar, this message translates to:
  /// **'أبيض|أسود|فضي|رمادي|أحمر|أزرق'**
  String get carColours;

  /// No description provided for @carYellow.
  ///
  /// In ar, this message translates to:
  /// **'أصفر'**
  String get carYellow;

  /// No description provided for @plateNumber.
  ///
  /// In ar, this message translates to:
  /// **'رقم اللوحة'**
  String get plateNumber;

  /// No description provided for @plateExample.
  ///
  /// In ar, this message translates to:
  /// **'حلب 156640'**
  String get plateExample;

  /// No description provided for @isCarYours.
  ///
  /// In ar, this message translates to:
  /// **'هل السيارة باسمك؟'**
  String get isCarYours;

  /// No description provided for @carIsMine.
  ///
  /// In ar, this message translates to:
  /// **'نعم، باسمي'**
  String get carIsMine;

  /// No description provided for @carIsOthers.
  ///
  /// In ar, this message translates to:
  /// **'لا، لشخص آخر'**
  String get carIsOthers;

  /// No description provided for @carIsOthersWhat.
  ///
  /// In ar, this message translates to:
  /// **'نحتاج موافقته الموقّعة وصورة هويته'**
  String get carIsOthersWhat;

  /// No description provided for @chooseCarFirst.
  ///
  /// In ar, this message translates to:
  /// **'اختر نوع السيارة'**
  String get chooseCarFirst;

  /// No description provided for @modelFirst.
  ///
  /// In ar, this message translates to:
  /// **'اكتب نوعها'**
  String get modelFirst;

  /// No description provided for @colourFirst.
  ///
  /// In ar, this message translates to:
  /// **'اختر لونها'**
  String get colourFirst;

  /// No description provided for @plateFirst.
  ///
  /// In ar, this message translates to:
  /// **'اكتب رقم اللوحة'**
  String get plateFirst;

  /// No description provided for @yourPapers.
  ///
  /// In ar, this message translates to:
  /// **'أوراقك'**
  String get yourPapers;

  /// No description provided for @papersOfCar.
  ///
  /// In ar, this message translates to:
  /// **'السيارة'**
  String get papersOfCar;

  /// No description provided for @photographPapers.
  ///
  /// In ar, this message translates to:
  /// **'{count, plural, few{صوّر {count} أوراق} many{صوّر {count} ورقة} other{صوّر {count} ورقة}}'**
  String photographPapers(int count);

  /// No description provided for @photographedOf.
  ///
  /// In ar, this message translates to:
  /// **'صوّرت {done} من {all}'**
  String photographedOf(int done, int all);

  /// No description provided for @allPapersReady.
  ///
  /// In ar, this message translates to:
  /// **'كل الأوراق جاهزة'**
  String get allPapersReady;

  /// No description provided for @papersKept.
  ///
  /// In ar, this message translates to:
  /// **'تستطيع أن تخرج وتكمل لاحقًا. ما أرسلته محفوظ، ونحذفه إن تركت الطلب {days, plural, =1{يومًا واحدًا} =2{يومين} few{{days} أيام} many{{days} يومًا} other{{days} يوم}}.'**
  String papersKept(int days);

  /// No description provided for @papersKeptSent.
  ///
  /// In ar, this message translates to:
  /// **'تستطيع أن تخرج وتكمل لاحقًا. ما أرسلته محفوظ.'**
  String get papersKeptSent;

  /// No description provided for @whoSeesPapers.
  ///
  /// In ar, this message translates to:
  /// **'لا يراها إلا من يراجع طلبك، ونكتب اسم كل من فتحها.'**
  String get whoSeesPapers;

  /// No description provided for @deleteApplication.
  ///
  /// In ar, this message translates to:
  /// **'احذف الطلب'**
  String get deleteApplication;

  /// No description provided for @firstPaper.
  ///
  /// In ar, this message translates to:
  /// **'ابدأ: {paper}'**
  String firstPaper(String paper);

  /// No description provided for @nextPaper.
  ///
  /// In ar, this message translates to:
  /// **'التالية: {paper}'**
  String nextPaper(String paper);

  /// No description provided for @sendItAgain.
  ///
  /// In ar, this message translates to:
  /// **'أرسلها مرة أخرى'**
  String get sendItAgain;

  /// No description provided for @sendApplication.
  ///
  /// In ar, this message translates to:
  /// **'أرسل الطلب'**
  String get sendApplication;

  /// No description provided for @sendPapers.
  ///
  /// In ar, this message translates to:
  /// **'أرسل الأوراق'**
  String get sendPapers;

  /// No description provided for @paperSending.
  ///
  /// In ar, this message translates to:
  /// **'نرسلها'**
  String get paperSending;

  /// No description provided for @paperArrived.
  ///
  /// In ar, this message translates to:
  /// **'وصلت'**
  String get paperArrived;

  /// No description provided for @paperAccepted.
  ///
  /// In ar, this message translates to:
  /// **'قبلناها'**
  String get paperAccepted;

  /// No description provided for @paperWaits.
  ///
  /// In ar, this message translates to:
  /// **'محفوظة على هاتفك، تُرسل حين يعود الإنترنت'**
  String get paperWaits;

  /// No description provided for @paperFailed.
  ///
  /// In ar, this message translates to:
  /// **'لم تصل، وهي محفوظة على هاتفك'**
  String get paperFailed;

  /// No description provided for @paperToBring.
  ///
  /// In ar, this message translates to:
  /// **'تحضرها معك إلى المقابلة'**
  String get paperToBring;

  /// No description provided for @paperLacks.
  ///
  /// In ar, this message translates to:
  /// **'ينقصها: {part}'**
  String paperLacks(String part);

  /// No description provided for @pictureNotTaken.
  ///
  /// In ar, this message translates to:
  /// **'{paper}: لم تُفتح الصورة عندنا. صوّرها مرة أخرى.'**
  String pictureNotTaken(String paper);

  /// No description provided for @paperIsHere.
  ///
  /// In ar, this message translates to:
  /// **'وصلت الصورة. تستطيع أن تبدلها قبل أن ترسل الطلب.'**
  String get paperIsHere;

  /// No description provided for @paperIsKept.
  ///
  /// In ar, this message translates to:
  /// **'الصورة محفوظة على هاتفك. تستطيع أن تبدلها قبل أن ترسل الطلب.'**
  String get paperIsKept;

  /// No description provided for @photographAgain.
  ///
  /// In ar, this message translates to:
  /// **'صوّرها من جديد'**
  String get photographAgain;

  /// No description provided for @pictureIsGood.
  ///
  /// In ar, this message translates to:
  /// **'الصورة جيدة'**
  String get pictureIsGood;

  /// No description provided for @portrait.
  ///
  /// In ar, this message translates to:
  /// **'صورتك الشخصية'**
  String get portrait;

  /// No description provided for @portraitHint.
  ///
  /// In ar, this message translates to:
  /// **'يراها الزبون قبل أن يركب معك'**
  String get portraitHint;

  /// No description provided for @portraitPart.
  ///
  /// In ar, this message translates to:
  /// **'وجهك، بلا نظارة شمسية'**
  String get portraitPart;

  /// No description provided for @identityCard.
  ///
  /// In ar, this message translates to:
  /// **'الهوية'**
  String get identityCard;

  /// No description provided for @bothSides.
  ///
  /// In ar, this message translates to:
  /// **'الوجهان'**
  String get bothSides;

  /// No description provided for @identityFront.
  ///
  /// In ar, this message translates to:
  /// **'وجه الهوية'**
  String get identityFront;

  /// No description provided for @identityBack.
  ///
  /// In ar, this message translates to:
  /// **'ظهر الهوية'**
  String get identityBack;

  /// No description provided for @drivingLicence.
  ///
  /// In ar, this message translates to:
  /// **'رخصة القيادة'**
  String get drivingLicence;

  /// No description provided for @licenceFront.
  ///
  /// In ar, this message translates to:
  /// **'وجه الرخصة'**
  String get licenceFront;

  /// No description provided for @licenceBack.
  ///
  /// In ar, this message translates to:
  /// **'ظهر الرخصة'**
  String get licenceBack;

  /// No description provided for @criminalRecord.
  ///
  /// In ar, this message translates to:
  /// **'ورقة «لا حكم عليه»'**
  String get criminalRecord;

  /// No description provided for @criminalRecordHint.
  ///
  /// In ar, this message translates to:
  /// **'{months, plural, =1{صدرت خلال آخر شهر} =2{صدرت خلال آخر شهرين} few{صدرت خلال آخر {months} أشهر} many{صدرت خلال آخر {months} شهرًا} other{صدرت خلال آخر {months} شهر}}'**
  String criminalRecordHint(int months);

  /// No description provided for @wholePaper.
  ///
  /// In ar, this message translates to:
  /// **'الورقة كاملة'**
  String get wholePaper;

  /// No description provided for @carPapers.
  ///
  /// In ar, this message translates to:
  /// **'أوراق السيارة'**
  String get carPapers;

  /// No description provided for @carPapersFront.
  ///
  /// In ar, this message translates to:
  /// **'الوجه الأول'**
  String get carPapersFront;

  /// No description provided for @carPapersBack.
  ///
  /// In ar, this message translates to:
  /// **'الوجه الثاني'**
  String get carPapersBack;

  /// No description provided for @insurance.
  ///
  /// In ar, this message translates to:
  /// **'تأمين السيارة'**
  String get insurance;

  /// No description provided for @insuranceHint.
  ///
  /// In ar, this message translates to:
  /// **'سارٍ اليوم'**
  String get insuranceHint;

  /// No description provided for @carPhotos.
  ///
  /// In ar, this message translates to:
  /// **'صور السيارة'**
  String get carPhotos;

  /// No description provided for @carPhotosHint.
  ///
  /// In ar, this message translates to:
  /// **'4 صور'**
  String get carPhotosHint;

  /// No description provided for @carFromFront.
  ///
  /// In ar, this message translates to:
  /// **'من الأمام، واللوحة ظاهرة'**
  String get carFromFront;

  /// No description provided for @carFromBack.
  ///
  /// In ar, this message translates to:
  /// **'من الخلف'**
  String get carFromBack;

  /// No description provided for @carFromSide.
  ///
  /// In ar, this message translates to:
  /// **'من الجانب'**
  String get carFromSide;

  /// No description provided for @carInside.
  ///
  /// In ar, this message translates to:
  /// **'من الداخل'**
  String get carInside;

  /// No description provided for @transportPermit.
  ///
  /// In ar, this message translates to:
  /// **'تصريح النقل بالتطبيق'**
  String get transportPermit;

  /// No description provided for @transportPermitHint.
  ///
  /// In ar, this message translates to:
  /// **'للسيارة الخاصة فقط'**
  String get transportPermitHint;

  /// No description provided for @ownerConsent.
  ///
  /// In ar, this message translates to:
  /// **'موافقة صاحب السيارة'**
  String get ownerConsent;

  /// No description provided for @ownerConsentHint.
  ///
  /// In ar, this message translates to:
  /// **'ورقة موقّعة، فيها اسمك ورقم اللوحة'**
  String get ownerConsentHint;

  /// No description provided for @ownerIdentityCard.
  ///
  /// In ar, this message translates to:
  /// **'هوية صاحب السيارة'**
  String get ownerIdentityCard;

  /// No description provided for @beforeRecord.
  ///
  /// In ar, this message translates to:
  /// **'قبل أن تصوّرها'**
  String get beforeRecord;

  /// No description provided for @recordIsPrivate.
  ///
  /// In ar, this message translates to:
  /// **'هذه الورقة خاصة جدًا، والقانون يطلب موافقتك المكتوبة عليها وحدها.'**
  String get recordIsPrivate;

  /// No description provided for @recordWhy.
  ///
  /// In ar, this message translates to:
  /// **'لماذا نطلبها؟'**
  String get recordWhy;

  /// No description provided for @recordWhyAnswer.
  ///
  /// In ar, this message translates to:
  /// **'لنطمئن الزبائن أن كل كابتن رُوجع.'**
  String get recordWhyAnswer;

  /// No description provided for @recordWho.
  ///
  /// In ar, this message translates to:
  /// **'من يراها؟'**
  String get recordWho;

  /// No description provided for @recordWhoAnswer.
  ///
  /// In ar, this message translates to:
  /// **'من يراجع طلبك في نوينا فقط، ويُكتب اسمه حين يفتحها.'**
  String get recordWhoAnswer;

  /// No description provided for @recordHowLong.
  ///
  /// In ar, this message translates to:
  /// **'إلى متى؟'**
  String get recordHowLong;

  /// No description provided for @recordHowLongAnswer.
  ///
  /// In ar, this message translates to:
  /// **'نحذف صورتها يوم نقرر في طلبك، ونحفظ أننا رأيناها وتاريخها.'**
  String get recordHowLongAnswer;

  /// No description provided for @recordConsent.
  ///
  /// In ar, this message translates to:
  /// **'أوافق أن تحفظ نوينا صورة هذه الورقة لهذا السبب فقط.'**
  String get recordConsent;

  /// No description provided for @agreeFirst.
  ///
  /// In ar, this message translates to:
  /// **'وافق أولًا'**
  String get agreeFirst;

  /// No description provided for @agreeAndPhotograph.
  ///
  /// In ar, this message translates to:
  /// **'أوافق وأصوّرها'**
  String get agreeAndPhotograph;

  /// No description provided for @bringItInstead.
  ///
  /// In ar, this message translates to:
  /// **'لا، أحضرها معي إلى المقابلة'**
  String get bringItInstead;

  /// No description provided for @takePicture.
  ///
  /// In ar, this message translates to:
  /// **'صوّر'**
  String get takePicture;

  /// No description provided for @fromMyPictures.
  ///
  /// In ar, this message translates to:
  /// **'من صوري'**
  String get fromMyPictures;

  /// No description provided for @isTextClear.
  ///
  /// In ar, this message translates to:
  /// **'هل تُقرأ كل الكتابة؟'**
  String get isTextClear;

  /// No description provided for @isPictureClear.
  ///
  /// In ar, this message translates to:
  /// **'هل الصورة واضحة؟'**
  String get isPictureClear;

  /// No description provided for @unclearAsksAgain.
  ///
  /// In ar, this message translates to:
  /// **'إن لم تكن واضحة، نطلبها منك مرة أخرى.'**
  String get unclearAsksAgain;

  /// No description provided for @tipDaylight.
  ///
  /// In ar, this message translates to:
  /// **'في ضوء النهار.'**
  String get tipDaylight;

  /// No description provided for @tipFace.
  ///
  /// In ar, this message translates to:
  /// **'انظر إلى الهاتف، والضوء أمامك.'**
  String get tipFace;

  /// No description provided for @tipPaper.
  ///
  /// In ar, this message translates to:
  /// **'ضعها على سطح داكن، داخل الإطار.'**
  String get tipPaper;

  /// No description provided for @clearNext.
  ///
  /// In ar, this message translates to:
  /// **'واضحة، التالية'**
  String get clearNext;

  /// No description provided for @clearSend.
  ///
  /// In ar, this message translates to:
  /// **'واضحة، أرسلها'**
  String get clearSend;

  /// No description provided for @takeAgain.
  ///
  /// In ar, this message translates to:
  /// **'أعد التصوير'**
  String get takeAgain;

  /// No description provided for @pictureOf.
  ///
  /// In ar, this message translates to:
  /// **'الصورة {at} من {all}'**
  String pictureOf(int at, int all);

  /// No description provided for @cameraLocked.
  ///
  /// In ar, this message translates to:
  /// **'الكاميرا مقفلة على نوينا'**
  String get cameraLocked;

  /// No description provided for @cameraLockedWhat.
  ///
  /// In ar, this message translates to:
  /// **'اسمح بها من إعدادات هاتفك، أو اختر صورة عندك.'**
  String get cameraLockedWhat;

  /// No description provided for @openSettings.
  ///
  /// In ar, this message translates to:
  /// **'افتح الإعدادات'**
  String get openSettings;

  /// No description provided for @cameraBroken.
  ///
  /// In ar, this message translates to:
  /// **'لم تفتح الكاميرا'**
  String get cameraBroken;

  /// No description provided for @cameraBrokenWhat.
  ///
  /// In ar, this message translates to:
  /// **'أغلق أي تطبيق آخر يستعملها وجرّب مرة أخرى، أو اختر صورة عندك.'**
  String get cameraBrokenWhat;

  /// No description provided for @pictureUnreadable.
  ///
  /// In ar, this message translates to:
  /// **'لم نستطع فتح هذه الصورة. صوّرها، أو اختر صورة أخرى.'**
  String get pictureUnreadable;

  /// No description provided for @pictureNotKept.
  ///
  /// In ar, this message translates to:
  /// **'لم نستطع حفظ الصورة. تأكد أن في هاتفك مساحة، ثم جرّب مرة أخرى.'**
  String get pictureNotKept;

  /// No description provided for @yourApplication.
  ///
  /// In ar, this message translates to:
  /// **'طلبك'**
  String get yourApplication;

  /// No description provided for @needAnotherPicture.
  ///
  /// In ar, this message translates to:
  /// **'نحتاج صورة أخرى'**
  String get needAnotherPicture;

  /// No description provided for @needAnotherPictureWhat.
  ///
  /// In ar, this message translates to:
  /// **'الباقي وصل ومحفوظ.'**
  String get needAnotherPictureWhat;

  /// No description provided for @waitForPapers.
  ///
  /// In ar, this message translates to:
  /// **'ننتظر أوراقك'**
  String get waitForPapers;

  /// No description provided for @waitForPapersWhat.
  ///
  /// In ar, this message translates to:
  /// **'يصوّرها المكتب عنك، أو صوّرها أنت من هنا.'**
  String get waitForPapersWhat;

  /// No description provided for @weReview.
  ///
  /// In ar, this message translates to:
  /// **'نراجع أوراقك'**
  String get weReview;

  /// No description provided for @weReviewWhat.
  ///
  /// In ar, this message translates to:
  /// **'تجد الجواب هنا، ونتصل بك إن احتجنا شيئًا.'**
  String get weReviewWhat;

  /// No description provided for @weMeet.
  ///
  /// In ar, this message translates to:
  /// **'نلتقي بك'**
  String get weMeet;

  /// No description provided for @weMeetWhat.
  ///
  /// In ar, this message translates to:
  /// **'أحضر الأوراق الأصلية، وتعال بالسيارة.'**
  String get weMeetWhat;

  /// No description provided for @weMeetWhatRecord.
  ///
  /// In ar, this message translates to:
  /// **'أحضر الأوراق الأصلية، ومعها ورقة «لا حكم عليه»، وتعال بالسيارة.'**
  String get weMeetWhatRecord;

  /// No description provided for @papersAccepted.
  ///
  /// In ar, this message translates to:
  /// **'أوراقك مقبولة'**
  String get papersAccepted;

  /// No description provided for @papersAcceptedWhat.
  ///
  /// In ar, this message translates to:
  /// **'نتصل بك لنتفق على موعد المقابلة.'**
  String get papersAcceptedWhat;

  /// No description provided for @oneStepLeft.
  ///
  /// In ar, this message translates to:
  /// **'بقيت خطوة عندنا'**
  String get oneStepLeft;

  /// No description provided for @oneStepLeftWhat.
  ///
  /// In ar, this message translates to:
  /// **'نفتح حسابك بعد قليل.'**
  String get oneStepLeftWhat;

  /// No description provided for @recordLeft.
  ///
  /// In ar, this message translates to:
  /// **'بقيت ورقة «لا حكم عليه»'**
  String get recordLeft;

  /// No description provided for @recordLeftWhat.
  ///
  /// In ar, this message translates to:
  /// **'أحضرها إلى المكتب لنفتح حسابك.'**
  String get recordLeftWhat;

  /// No description provided for @yourMeeting.
  ///
  /// In ar, this message translates to:
  /// **'موعدك'**
  String get yourMeeting;

  /// No description provided for @atHour.
  ///
  /// In ar, this message translates to:
  /// **'الساعة {time}'**
  String atHour(String time);

  /// No description provided for @beforeMeeting.
  ///
  /// In ar, this message translates to:
  /// **'قبل الموعد: {note}'**
  String beforeMeeting(String note);

  /// No description provided for @papersLeft.
  ///
  /// In ar, this message translates to:
  /// **'{count, plural, =1{بقيت ورقة واحدة} =2{بقيت ورقتان} few{بقيت {count} أوراق} many{بقيت {count} ورقة} other{بقيت {count} ورقة}}'**
  String papersLeft(int count);

  /// No description provided for @papersLeftPhotograph.
  ///
  /// In ar, this message translates to:
  /// **'{left}، صوّرها'**
  String papersLeftPhotograph(String left);

  /// No description provided for @allArrived.
  ///
  /// In ar, this message translates to:
  /// **'وصل كل شيء. لا حاجة أن تنتظر هنا.'**
  String get allArrived;

  /// No description provided for @pathArrived.
  ///
  /// In ar, this message translates to:
  /// **'وصل طلبك'**
  String get pathArrived;

  /// No description provided for @pathPapers.
  ///
  /// In ar, this message translates to:
  /// **'الأوراق'**
  String get pathPapers;

  /// No description provided for @pathPapersBring.
  ///
  /// In ar, this message translates to:
  /// **'بقيت ورقة تحضرها معك'**
  String get pathPapersBring;

  /// No description provided for @pathPapersAccepted.
  ///
  /// In ar, this message translates to:
  /// **'قبلناها كلها'**
  String get pathPapersAccepted;

  /// No description provided for @pathPapersPicture.
  ///
  /// In ar, this message translates to:
  /// **'ننتظر صورة منك'**
  String get pathPapersPicture;

  /// No description provided for @pathPapersReview.
  ///
  /// In ar, this message translates to:
  /// **'نراجعها الآن'**
  String get pathPapersReview;

  /// No description provided for @pathMeet.
  ///
  /// In ar, this message translates to:
  /// **'المقابلة وفحص السيارة'**
  String get pathMeet;

  /// No description provided for @pathMeetWhat.
  ///
  /// In ar, this message translates to:
  /// **'وتوقّع الاتفاق'**
  String get pathMeetWhat;

  /// No description provided for @withdrawApplication.
  ///
  /// In ar, this message translates to:
  /// **'اسحب الطلب'**
  String get withdrawApplication;

  /// No description provided for @timeDoesNotFit.
  ///
  /// In ar, this message translates to:
  /// **'لا يناسبني الموعد'**
  String get timeDoesNotFit;

  /// No description provided for @whenDoesItFit.
  ///
  /// In ar, this message translates to:
  /// **'متى يناسبك؟'**
  String get whenDoesItFit;

  /// No description provided for @whenDoesItFitWhat.
  ///
  /// In ar, this message translates to:
  /// **'اتصل بنا ونغيّر الموعد معك. الموعد الجديد يظهر هنا.'**
  String get whenDoesItFitWhat;

  /// No description provided for @keepMeeting.
  ///
  /// In ar, this message translates to:
  /// **'أبقي الموعد'**
  String get keepMeeting;

  /// No description provided for @rejected.
  ///
  /// In ar, this message translates to:
  /// **'لم نقبل طلبك هذه المرة'**
  String get rejected;

  /// No description provided for @reviewerWrote.
  ///
  /// In ar, this message translates to:
  /// **'كتب لك من راجعه'**
  String get reviewerWrote;

  /// No description provided for @rejectedWhat.
  ///
  /// In ar, this message translates to:
  /// **'إن أصلحت هذا، فقدّم من جديد. تبقى أوراقك المقبولة {days, plural, =1{يومًا واحدًا} =2{يومين} few{{days} أيام} many{{days} يومًا} other{{days} يوم}} حتى لا تصوّرها مرة ثانية، ثم نحذفها. أما ورقة «لا حكم عليه» فحذفناها الآن.'**
  String rejectedWhat(int days);

  /// No description provided for @againAgrees.
  ///
  /// In ar, this message translates to:
  /// **'حين تقدّم من جديد، توافق أن تحفظ نوينا بياناتك وصور أوراقك لتراجع طلبك.'**
  String get againAgrees;

  /// No description provided for @applyAgain.
  ///
  /// In ar, this message translates to:
  /// **'قدّم من جديد'**
  String get applyAgain;

  /// No description provided for @deletePapersNow.
  ///
  /// In ar, this message translates to:
  /// **'احذف أوراقي الآن'**
  String get deletePapersNow;

  /// No description provided for @deleteQuestion.
  ///
  /// In ar, this message translates to:
  /// **'تحذف الطلب؟'**
  String get deleteQuestion;

  /// No description provided for @deleteQuestionWhat.
  ///
  /// In ar, this message translates to:
  /// **'نحذف كل الأوراق التي أرسلتها الآن. وتستطيع أن تبدأ من جديد في أي يوم.'**
  String get deleteQuestionWhat;

  /// No description provided for @deleteForGood.
  ///
  /// In ar, this message translates to:
  /// **'احذف الطلب وأوراقه'**
  String get deleteForGood;

  /// No description provided for @keepIt.
  ///
  /// In ar, this message translates to:
  /// **'لا، أبقِه'**
  String get keepIt;

  /// No description provided for @applicationOver.
  ///
  /// In ar, this message translates to:
  /// **'انتهى طلبك. حذفنا أوراقه، وتستطيع أن تبدأ من جديد في أي يوم.'**
  String get applicationOver;

  /// No description provided for @signOutWhatApplicant.
  ///
  /// In ar, this message translates to:
  /// **'طلبك محفوظ عندنا. ترجع إليه برقمك ورمز جديد.'**
  String get signOutWhatApplicant;

  /// No description provided for @signOutDropsPictures.
  ///
  /// In ar, this message translates to:
  /// **'على هاتفك صور لم تصل إلينا بعد. إن خرجت الآن نحذفها، وتصوّرها مرة ثانية.'**
  String get signOutDropsPictures;

  /// No description provided for @picturesWaitHere.
  ///
  /// In ar, this message translates to:
  /// **'ما تصوّره يبقى على هاتفك ونرسله وحدنا.'**
  String get picturesWaitHere;

  /// No description provided for @pageDidNotOpen.
  ///
  /// In ar, this message translates to:
  /// **'لم تفتح هذه الصفحة'**
  String get pageDidNotOpen;

  /// No description provided for @pageDidNotOpenWhat.
  ///
  /// In ar, this message translates to:
  /// **'الخطأ عندنا وليس منك، وأوراقك محفوظة.'**
  String get pageDidNotOpenWhat;

  /// No description provided for @pageNeedsInternet.
  ///
  /// In ar, this message translates to:
  /// **'نحتاج الإنترنت لنفتحها أول مرة. أوراقك محفوظة.'**
  String get pageNeedsInternet;

  /// No description provided for @changedMeanwhile.
  ///
  /// In ar, this message translates to:
  /// **'تغيّر طلبك قبل قليل. هذا حاله الآن.'**
  String get changedMeanwhile;

  /// No description provided for @helloCaptainNow.
  ///
  /// In ar, this message translates to:
  /// **'أهلًا بك كابتن {name}'**
  String helloCaptainNow(String name);

  /// No description provided for @accountIsReady.
  ///
  /// In ar, this message translates to:
  /// **'صار حسابك جاهزًا. تصلك الطلبات حين تضغط «ابدأ العمل».'**
  String get accountIsReady;

  /// No description provided for @letsBegin.
  ///
  /// In ar, this message translates to:
  /// **'هيا نبدأ'**
  String get letsBegin;

  /// No description provided for @carIsBusy.
  ///
  /// In ar, this message translates to:
  /// **'سيارتك في العمل الآن'**
  String get carIsBusy;

  /// No description provided for @carIsBusyWhat.
  ///
  /// In ar, this message translates to:
  /// **'كابتن آخر يعمل بالسيارة {plate}. تبدأ أنت حين يخرج هو من العمل.'**
  String carIsBusyWhat(String plate);

  /// No description provided for @carStillBusy.
  ///
  /// In ar, this message translates to:
  /// **'ما زال يعمل بها.'**
  String get carStillBusy;

  /// No description provided for @tryCarAgain.
  ///
  /// In ar, this message translates to:
  /// **'جرّب مرة أخرى'**
  String get tryCarAgain;

  /// No description provided for @whoDrivesIt.
  ///
  /// In ar, this message translates to:
  /// **'لا أعرف من يعمل بها'**
  String get whoDrivesIt;

  /// No description provided for @understood.
  ///
  /// In ar, this message translates to:
  /// **'فهمت'**
  String get understood;

  /// No description provided for @writeCode.
  ///
  /// In ar, this message translates to:
  /// **'اكتب الرمز'**
  String get writeCode;

  /// No description provided for @codeSentTo.
  ///
  /// In ar, this message translates to:
  /// **'أرسلناه برسالة إلى {number}'**
  String codeSentTo(String number);

  /// No description provided for @codeDigits.
  ///
  /// In ar, this message translates to:
  /// **'رمز الدخول، كتبت {count} من 6'**
  String codeDigits(int count);

  /// No description provided for @eraseDigit.
  ///
  /// In ar, this message translates to:
  /// **'امسح رقمًا'**
  String get eraseDigit;

  /// No description provided for @checkingCode.
  ///
  /// In ar, this message translates to:
  /// **'نتأكد من الرمز…'**
  String get checkingCode;

  /// No description provided for @newCodeAfter.
  ///
  /// In ar, this message translates to:
  /// **'لم يصل؟ اطلب رمزًا جديدًا بعد {seconds, plural, =1{ثانية واحدة} =2{ثانيتين} few{{seconds} ثوانٍ} many{{seconds} ثانية} other{{seconds} ثانية}}'**
  String newCodeAfter(int seconds);

  /// No description provided for @sendNewCode.
  ///
  /// In ar, this message translates to:
  /// **'أرسل رمزًا جديدًا'**
  String get sendNewCode;

  /// No description provided for @pasteCode.
  ///
  /// In ar, this message translates to:
  /// **'الصق الرمز المنسوخ'**
  String get pasteCode;

  /// No description provided for @nothingToPaste.
  ///
  /// In ar, this message translates to:
  /// **'لا يوجد رمز من 6 أرقام فيما نسخته.'**
  String get nothingToPaste;

  /// No description provided for @wrongCode.
  ///
  /// In ar, this message translates to:
  /// **'الرمز غير صحيح. {count, plural, =1{بقيت لك محاولة واحدة} =2{بقيت لك محاولتان} few{بقيت لك {count} محاولات} many{بقيت لك {count} محاولة} other{بقيت لك {count} محاولة}}.'**
  String wrongCode(int count);

  /// No description provided for @deadCode.
  ///
  /// In ar, this message translates to:
  /// **'توقف الرمز بعد {count} محاولات. اطلب رمزًا جديدًا.'**
  String deadCode(String count);

  /// No description provided for @oldCode.
  ///
  /// In ar, this message translates to:
  /// **'انتهى وقت الرمز. اطلب رمزًا جديدًا.'**
  String get oldCode;

  /// No description provided for @aboutYou.
  ///
  /// In ar, this message translates to:
  /// **'عرّفنا بنفسك'**
  String get aboutYou;

  /// No description provided for @whoSeesName.
  ///
  /// In ar, this message translates to:
  /// **'يرى الكابتن اسمك الأول فقط.'**
  String get whoSeesName;

  /// No description provided for @firstName.
  ///
  /// In ar, this message translates to:
  /// **'الاسم الأول'**
  String get firstName;

  /// No description provided for @lastName.
  ///
  /// In ar, this message translates to:
  /// **'الكنية'**
  String get lastName;

  /// No description provided for @firstNameExample.
  ///
  /// In ar, this message translates to:
  /// **'خالد'**
  String get firstNameExample;

  /// No description provided for @lastNameExample.
  ///
  /// In ar, this message translates to:
  /// **'الحسن'**
  String get lastNameExample;

  /// No description provided for @gender.
  ///
  /// In ar, this message translates to:
  /// **'الجنس'**
  String get gender;

  /// No description provided for @man.
  ///
  /// In ar, this message translates to:
  /// **'رجل'**
  String get man;

  /// No description provided for @woman.
  ///
  /// In ar, this message translates to:
  /// **'امرأة'**
  String get woman;

  /// No description provided for @birthDate.
  ///
  /// In ar, this message translates to:
  /// **'تاريخ الميلاد'**
  String get birthDate;

  /// No description provided for @birthDateFor.
  ///
  /// In ar, this message translates to:
  /// **'اختياري، للسفر والعمرة'**
  String get birthDateFor;

  /// No description provided for @yourBirthDate.
  ///
  /// In ar, this message translates to:
  /// **'تاريخ ميلادك'**
  String get yourBirthDate;

  /// No description provided for @withoutBirthDate.
  ///
  /// In ar, this message translates to:
  /// **'بلا تاريخ'**
  String get withoutBirthDate;

  /// No description provided for @day.
  ///
  /// In ar, this message translates to:
  /// **'اليوم'**
  String get day;

  /// No description provided for @monthLabel.
  ///
  /// In ar, this message translates to:
  /// **'الشهر'**
  String get monthLabel;

  /// No description provided for @year.
  ///
  /// In ar, this message translates to:
  /// **'السنة'**
  String get year;

  /// No description provided for @month.
  ///
  /// In ar, this message translates to:
  /// **'{month, select, m1{كانون الثاني} m2{شباط} m3{آذار} m4{نيسان} m5{أيار} m6{حزيران} m7{تموز} m8{آب} m9{أيلول} m10{تشرين الأول} m11{تشرين الثاني} other{كانون الأول}}'**
  String month(String month);

  /// No description provided for @consent.
  ///
  /// In ar, this message translates to:
  /// **'أوافق أن تحفظ نوينا بياناتي ورحلاتي لتقديم الخدمة.'**
  String get consent;

  /// No description provided for @whatWeKeep.
  ///
  /// In ar, this message translates to:
  /// **'ماذا نحفظ ولماذا'**
  String get whatWeKeep;

  /// No description provided for @keepNumber.
  ///
  /// In ar, this message translates to:
  /// **'رقمك'**
  String get keepNumber;

  /// No description provided for @keepNumberFor.
  ///
  /// In ar, this message translates to:
  /// **'للدخول'**
  String get keepNumberFor;

  /// No description provided for @keepName.
  ///
  /// In ar, this message translates to:
  /// **'اسمك الأول'**
  String get keepName;

  /// No description provided for @keepNameFor.
  ///
  /// In ar, this message translates to:
  /// **'يراه الكابتن'**
  String get keepNameFor;

  /// No description provided for @keepLastNameFor.
  ///
  /// In ar, this message translates to:
  /// **'للتذاكر والحجوزات'**
  String get keepLastNameFor;

  /// No description provided for @keepGender.
  ///
  /// In ar, this message translates to:
  /// **'رجل أو امرأة'**
  String get keepGender;

  /// No description provided for @keepGenderFor.
  ///
  /// In ar, this message translates to:
  /// **'مقاعد البولمان'**
  String get keepGenderFor;

  /// No description provided for @keepBirthDate.
  ///
  /// In ar, this message translates to:
  /// **'تاريخ الميلاد'**
  String get keepBirthDate;

  /// No description provided for @keepBirthDateFor.
  ///
  /// In ar, this message translates to:
  /// **'السفر، اختياري'**
  String get keepBirthDateFor;

  /// No description provided for @keepRides.
  ///
  /// In ar, this message translates to:
  /// **'رحلاتك'**
  String get keepRides;

  /// No description provided for @keepRidesFor.
  ///
  /// In ar, this message translates to:
  /// **'وصولاتك والشكاوى'**
  String get keepRidesFor;

  /// No description provided for @keepPhotoFor.
  ///
  /// In ar, this message translates to:
  /// **'لحسابك، اختيارية'**
  String get keepPhotoFor;

  /// No description provided for @keepPlaces.
  ///
  /// In ar, this message translates to:
  /// **'أماكنك المحفوظة'**
  String get keepPlaces;

  /// No description provided for @keepPlacesFor.
  ///
  /// In ar, this message translates to:
  /// **'لتطلب إليها بلمسة'**
  String get keepPlacesFor;

  /// No description provided for @weDoNotSell.
  ///
  /// In ar, this message translates to:
  /// **'لا نبيع بياناتك.'**
  String get weDoNotSell;

  /// No description provided for @begin.
  ///
  /// In ar, this message translates to:
  /// **'ابدأ'**
  String get begin;

  /// No description provided for @firstNameFirst.
  ///
  /// In ar, this message translates to:
  /// **'اكتب اسمك الأول'**
  String get firstNameFirst;

  /// No description provided for @lastNameFirst.
  ///
  /// In ar, this message translates to:
  /// **'اكتب كنيتك'**
  String get lastNameFirst;

  /// No description provided for @genderFirst.
  ///
  /// In ar, this message translates to:
  /// **'اختر رجل أو امرأة'**
  String get genderFirst;

  /// No description provided for @consentFirst.
  ///
  /// In ar, this message translates to:
  /// **'وافق أولًا لنكمل'**
  String get consentFirst;

  /// No description provided for @hello.
  ///
  /// In ar, this message translates to:
  /// **'أهلًا يا {name}'**
  String hello(String name);

  /// No description provided for @helloCaptain.
  ///
  /// In ar, this message translates to:
  /// **'أهلًا كابتن {name}'**
  String helloCaptain(String name);

  /// No description provided for @myAccount.
  ///
  /// In ar, this message translates to:
  /// **'حسابي'**
  String get myAccount;

  /// No description provided for @signOut.
  ///
  /// In ar, this message translates to:
  /// **'تسجيل الخروج'**
  String get signOut;

  /// No description provided for @signOutQuestion.
  ///
  /// In ar, this message translates to:
  /// **'تسجّل الخروج؟'**
  String get signOutQuestion;

  /// No description provided for @signOutWhat.
  ///
  /// In ar, this message translates to:
  /// **'تبقى رحلاتك محفوظة. ترجع إليها برقمك ورمز جديد.'**
  String get signOutWhat;

  /// No description provided for @signOutWhatCaptain.
  ///
  /// In ar, this message translates to:
  /// **'لا تصلك طلبات على هذا الهاتف حتى تدخل من جديد. رحلاتك تبقى محفوظة.'**
  String get signOutWhatCaptain;

  /// No description provided for @signOutWaits.
  ///
  /// In ar, this message translates to:
  /// **'رحلتك الأخيرة ومبلغها ما زالا على هذا الهاتف فقط. نرسلهما تلقائيًا حين يعود الإنترنت، وبعدها تستطيع الخروج.'**
  String get signOutWaits;

  /// No description provided for @stayHere.
  ///
  /// In ar, this message translates to:
  /// **'أبقى هنا'**
  String get stayHere;

  /// No description provided for @notReachable.
  ///
  /// In ar, this message translates to:
  /// **'تعذّر الوصول إلى نوينا. تحقق من الإنترنت ثم أعد المحاولة.'**
  String get notReachable;

  /// No description provided for @databaseDown.
  ///
  /// In ar, this message translates to:
  /// **'نوينا تعمل، لكن حفظ الطلب تعذّر الآن. أعد المحاولة بعد قليل.'**
  String get databaseDown;

  /// No description provided for @unexpected.
  ///
  /// In ar, this message translates to:
  /// **'حدث خطأ غير متوقع. أعد المحاولة، وإن تكرر فأرسل لنا هذا الرمز: {code}'**
  String unexpected(String code);

  /// No description provided for @retry.
  ///
  /// In ar, this message translates to:
  /// **'أعد المحاولة'**
  String get retry;

  /// No description provided for @offline.
  ///
  /// In ar, this message translates to:
  /// **'بلا إنترنت'**
  String get offline;

  /// No description provided for @waitsForInternet.
  ///
  /// In ar, this message translates to:
  /// **'ينتظر الإنترنت'**
  String get waitsForInternet;

  /// No description provided for @clear.
  ///
  /// In ar, this message translates to:
  /// **'امسح'**
  String get clear;

  /// No description provided for @close.
  ///
  /// In ar, this message translates to:
  /// **'أغلق'**
  String get close;

  /// No description provided for @loading.
  ///
  /// In ar, this message translates to:
  /// **'جارٍ التحميل…'**
  String get loading;

  /// No description provided for @seat.
  ///
  /// In ar, this message translates to:
  /// **'المقعد {number}، {look}'**
  String seat(String number, String look);

  /// No description provided for @seatFree.
  ///
  /// In ar, this message translates to:
  /// **'فارغ'**
  String get seatFree;

  /// No description provided for @seatChosen.
  ///
  /// In ar, this message translates to:
  /// **'اخترته'**
  String get seatChosen;

  /// No description provided for @seatMan.
  ///
  /// In ar, this message translates to:
  /// **'محجوز لرجل'**
  String get seatMan;

  /// No description provided for @seatWoman.
  ///
  /// In ar, this message translates to:
  /// **'محجوز لامرأة'**
  String get seatWoman;

  /// No description provided for @seatHeld.
  ///
  /// In ar, this message translates to:
  /// **'محجوز مؤقتًا'**
  String get seatHeld;

  /// No description provided for @seatUnsold.
  ///
  /// In ar, this message translates to:
  /// **'لا يُباع هنا'**
  String get seatUnsold;

  /// No description provided for @seatLost.
  ///
  /// In ar, this message translates to:
  /// **'سبقك أحد إلى المقعد {number}. لم يُحجز لك شيء. اختر غيره.'**
  String seatLost(String number);

  /// No description provided for @coachDriver.
  ///
  /// In ar, this message translates to:
  /// **'السائق'**
  String get coachDriver;

  /// No description provided for @coachDoor.
  ///
  /// In ar, this message translates to:
  /// **'الباب'**
  String get coachDoor;

  /// No description provided for @from.
  ///
  /// In ar, this message translates to:
  /// **'من'**
  String get from;

  /// No description provided for @to.
  ///
  /// In ar, this message translates to:
  /// **'إلى'**
  String get to;

  /// No description provided for @passenger.
  ///
  /// In ar, this message translates to:
  /// **'الراكب'**
  String get passenger;

  /// No description provided for @seatOfTicket.
  ///
  /// In ar, this message translates to:
  /// **'المقعد'**
  String get seatOfTicket;

  /// No description provided for @cancelled.
  ///
  /// In ar, this message translates to:
  /// **'ملغاة'**
  String get cancelled;

  /// No description provided for @notPaid.
  ///
  /// In ar, this message translates to:
  /// **'حجز غير مدفوع'**
  String get notPaid;

  /// No description provided for @currency.
  ///
  /// In ar, this message translates to:
  /// **'ل.س'**
  String get currency;

  /// No description provided for @comma.
  ///
  /// In ar, this message translates to:
  /// **'، '**
  String get comma;

  /// No description provided for @map.
  ///
  /// In ar, this message translates to:
  /// **'الخريطة'**
  String get map;

  /// No description provided for @mapWithPin.
  ///
  /// In ar, this message translates to:
  /// **'الخريطة، والدبوس في وسطها. تستطيع أيضًا أن تبحث عن المكان بالاسم.'**
  String get mapWithPin;

  /// No description provided for @tabHome.
  ///
  /// In ar, this message translates to:
  /// **'الرئيسية'**
  String get tabHome;

  /// No description provided for @tabRides.
  ///
  /// In ar, this message translates to:
  /// **'رحلاتي'**
  String get tabRides;

  /// No description provided for @tabHelp.
  ///
  /// In ar, this message translates to:
  /// **'المساعدة'**
  String get tabHelp;

  /// No description provided for @whereTo.
  ///
  /// In ar, this message translates to:
  /// **'إلى أين يا {name}؟'**
  String whereTo(String name);

  /// No description provided for @whereToShort.
  ///
  /// In ar, this message translates to:
  /// **'إلى أين؟'**
  String get whereToShort;

  /// No description provided for @findPlace.
  ///
  /// In ar, this message translates to:
  /// **'ابحث عن مكان أو معلم'**
  String get findPlace;

  /// No description provided for @findExample.
  ///
  /// In ar, this message translates to:
  /// **'مشفى، سوق، جامع'**
  String get findExample;

  /// No description provided for @findExampleAleppo.
  ///
  /// In ar, this message translates to:
  /// **'مشفى، سوق، حلب'**
  String get findExampleAleppo;

  /// No description provided for @homePlace.
  ///
  /// In ar, this message translates to:
  /// **'البيت'**
  String get homePlace;

  /// No description provided for @workPlace.
  ///
  /// In ar, this message translates to:
  /// **'العمل'**
  String get workPlace;

  /// No description provided for @onTheMap.
  ///
  /// In ar, this message translates to:
  /// **'على الخريطة'**
  String get onTheMap;

  /// No description provided for @nearestToYou.
  ///
  /// In ar, this message translates to:
  /// **'الأقرب إليك'**
  String get nearestToYou;

  /// No description provided for @cityPlaces.
  ///
  /// In ar, this message translates to:
  /// **'أماكن في المدينة'**
  String get cityPlaces;

  /// No description provided for @inAzaz.
  ///
  /// In ar, this message translates to:
  /// **'في أعزاز'**
  String get inAzaz;

  /// No description provided for @kindAleppo.
  ///
  /// In ar, this message translates to:
  /// **'حلب'**
  String get kindAleppo;

  /// No description provided for @toAleppoWhole.
  ///
  /// In ar, this message translates to:
  /// **'إلى حلب، السعر للسيارة كلها'**
  String get toAleppoWhole;

  /// No description provided for @farWholeCar.
  ///
  /// In ar, this message translates to:
  /// **'{far}، للسيارة كلها'**
  String farWholeCar(String far);

  /// No description provided for @houseInAleppo.
  ///
  /// In ar, this message translates to:
  /// **'باب بيت في حلب'**
  String get houseInAleppo;

  /// No description provided for @houseInAleppoWhat.
  ///
  /// In ar, this message translates to:
  /// **'حدّده على الخريطة'**
  String get houseInAleppoWhat;

  /// No description provided for @fromAleppo.
  ///
  /// In ar, this message translates to:
  /// **'من حلب إلى أعزاز'**
  String get fromAleppo;

  /// No description provided for @fromAleppoWhat.
  ///
  /// In ar, this message translates to:
  /// **'نسأل أولًا عن كابتن قربك'**
  String get fromAleppoWhat;

  /// No description provided for @doorCount.
  ///
  /// In ar, this message translates to:
  /// **'{count, select, d2{بابان} d3{ثلاثة أبواب} d4{أربعة أبواب} d5{خمسة أبواب} d6{ستة أبواب} d7{سبعة أبواب} other{ثمانية أبواب}}'**
  String doorCount(String count);

  /// No description provided for @whichDoor.
  ///
  /// In ar, this message translates to:
  /// **'أي باب؟'**
  String get whichDoor;

  /// No description provided for @whichDoorTo.
  ///
  /// In ar, this message translates to:
  /// **'{name} مكان كبير. يأخذك الكابتن إلى الباب الذي تختاره.'**
  String whichDoorTo(String name);

  /// No description provided for @whichDoorFrom.
  ///
  /// In ar, this message translates to:
  /// **'{name} مكان كبير. يلتقيك الكابتن عند الباب الذي تختاره.'**
  String whichDoorFrom(String name);

  /// No description provided for @mainDoorWhy.
  ///
  /// In ar, this message translates to:
  /// **'إن لم تكن متأكدًا، اختر هذا'**
  String get mainDoorWhy;

  /// No description provided for @doorOf.
  ///
  /// In ar, this message translates to:
  /// **'{door}، {place}'**
  String doorOf(String door, String place);

  /// No description provided for @chooseDoorOf.
  ///
  /// In ar, this message translates to:
  /// **'اختر بابًا من {name}'**
  String chooseDoorOf(String name);

  /// No description provided for @noLocation.
  ///
  /// In ar, this message translates to:
  /// **'الموقع مغلق، فلا نعرف مكانك.'**
  String get noLocation;

  /// No description provided for @locationRefused.
  ///
  /// In ar, this message translates to:
  /// **'لم تسمح لنوينا بالموقع، فلا نعرف مكانك.'**
  String get locationRefused;

  /// No description provided for @turnOnLocation.
  ///
  /// In ar, this message translates to:
  /// **'شغّل الموقع'**
  String get turnOnLocation;

  /// No description provided for @noLocationMeet.
  ///
  /// In ar, this message translates to:
  /// **'موقعك مغلق. شغّله لنعرف مكانك، أو حرّك الخريطة تحت الدبوس.'**
  String get noLocationMeet;

  /// No description provided for @wentThere.
  ///
  /// In ar, this message translates to:
  /// **'ذهبت إليه {day}'**
  String wentThere(String day);

  /// No description provided for @nearPlace.
  ///
  /// In ar, this message translates to:
  /// **'قرب {name}'**
  String nearPlace(String name);

  /// No description provided for @placeOnMap.
  ///
  /// In ar, this message translates to:
  /// **'مكان على الخريطة'**
  String get placeOnMap;

  /// No description provided for @placeInAleppo.
  ///
  /// In ar, this message translates to:
  /// **'مكان في حلب'**
  String get placeInAleppo;

  /// No description provided for @yourPlace.
  ///
  /// In ar, this message translates to:
  /// **'مكانك الآن'**
  String get yourPlace;

  /// No description provided for @setYourPlace.
  ///
  /// In ar, this message translates to:
  /// **'حدّد مكانك'**
  String get setYourPlace;

  /// No description provided for @change.
  ///
  /// In ar, this message translates to:
  /// **'غيّر'**
  String get change;

  /// No description provided for @changeThis.
  ///
  /// In ar, this message translates to:
  /// **'{what}: {place}، غيّره'**
  String changeThis(String what, String place);

  /// No description provided for @kindHospitals.
  ///
  /// In ar, this message translates to:
  /// **'مشافٍ'**
  String get kindHospitals;

  /// No description provided for @kindMarkets.
  ///
  /// In ar, this message translates to:
  /// **'أسواق'**
  String get kindMarkets;

  /// No description provided for @kindMosques.
  ///
  /// In ar, this message translates to:
  /// **'جوامع'**
  String get kindMosques;

  /// No description provided for @kindLandmarks.
  ///
  /// In ar, this message translates to:
  /// **'دوائر ومعالم'**
  String get kindLandmarks;

  /// No description provided for @kindSchools.
  ///
  /// In ar, this message translates to:
  /// **'مدارس'**
  String get kindSchools;

  /// No description provided for @placesFound.
  ///
  /// In ar, this message translates to:
  /// **'{count, plural, =1{مكان واحد} =2{مكانان} few{{count} أماكن} many{{count} مكانًا} other{{count} مكان}}'**
  String placesFound(int count);

  /// No description provided for @searchesHere.
  ///
  /// In ar, this message translates to:
  /// **'نبحث في الأماكن المحفوظة على هاتفك.'**
  String get searchesHere;

  /// No description provided for @notFound.
  ///
  /// In ar, this message translates to:
  /// **'لم نجد «{text}»'**
  String notFound(String text);

  /// No description provided for @notFoundWhat.
  ///
  /// In ar, this message translates to:
  /// **'جرّب اسم أقرب جامع أو دوار، أو حدّده على الخريطة.'**
  String get notFoundWhat;

  /// No description provided for @noPlacesYet.
  ///
  /// In ar, this message translates to:
  /// **'لم تصل الأماكن إلى هاتفك بعد'**
  String get noPlacesYet;

  /// No description provided for @noPlacesYetWhat.
  ///
  /// In ar, this message translates to:
  /// **'تصل وحدها حين يعود الإنترنت. والآن حدّد وجهتك على الخريطة.'**
  String get noPlacesYetWhat;

  /// No description provided for @setOnMap.
  ///
  /// In ar, this message translates to:
  /// **'حدّد على الخريطة'**
  String get setOnMap;

  /// No description provided for @setOnMapWhy.
  ///
  /// In ar, this message translates to:
  /// **'إن لم تجد المكان بالاسم'**
  String get setOnMapWhy;

  /// No description provided for @movePin.
  ///
  /// In ar, this message translates to:
  /// **'حرّك الخريطة تحت الدبوس'**
  String get movePin;

  /// No description provided for @myDestination.
  ///
  /// In ar, this message translates to:
  /// **'هنا وجهتي'**
  String get myDestination;

  /// No description provided for @awayFromYou.
  ///
  /// In ar, this message translates to:
  /// **'{far} منك'**
  String awayFromYou(String far);

  /// No description provided for @meetWhere.
  ///
  /// In ar, this message translates to:
  /// **'أين يلتقيك الكابتن؟'**
  String get meetWhere;

  /// No description provided for @meetHere.
  ///
  /// In ar, this message translates to:
  /// **'يلتقيني هنا'**
  String get meetHere;

  /// No description provided for @whereIsHome.
  ///
  /// In ar, this message translates to:
  /// **'أين البيت؟'**
  String get whereIsHome;

  /// No description provided for @whereIsWork.
  ///
  /// In ar, this message translates to:
  /// **'أين العمل؟'**
  String get whereIsWork;

  /// No description provided for @whereIsPlace.
  ///
  /// In ar, this message translates to:
  /// **'أين المكان؟'**
  String get whereIsPlace;

  /// No description provided for @here.
  ///
  /// In ar, this message translates to:
  /// **'هنا'**
  String get here;

  /// No description provided for @placeName.
  ///
  /// In ar, this message translates to:
  /// **'اسم المكان'**
  String get placeName;

  /// No description provided for @placeNameExample.
  ///
  /// In ar, this message translates to:
  /// **'بيت أهلي'**
  String get placeNameExample;

  /// No description provided for @placeNameFirst.
  ///
  /// In ar, this message translates to:
  /// **'اكتب اسم المكان'**
  String get placeNameFirst;

  /// No description provided for @kilometres.
  ///
  /// In ar, this message translates to:
  /// **'{count} كم'**
  String kilometres(String count);

  /// No description provided for @metres.
  ///
  /// In ar, this message translates to:
  /// **'{count} متر'**
  String metres(String count);

  /// No description provided for @minutes.
  ///
  /// In ar, this message translates to:
  /// **'{count, plural, =1{دقيقة واحدة} =2{دقيقتين} few{{count} دقائق} many{{count} دقيقة} other{{count} دقيقة}}'**
  String minutes(int count);

  /// No description provided for @farAndLong.
  ///
  /// In ar, this message translates to:
  /// **'{far}، نحو {minutes}'**
  String farAndLong(String far, String minutes);

  /// No description provided for @carKind.
  ///
  /// In ar, this message translates to:
  /// **'نوع السيارة'**
  String get carKind;

  /// No description provided for @taxi.
  ///
  /// In ar, this message translates to:
  /// **'تكسي أصفر'**
  String get taxi;

  /// No description provided for @privateCar.
  ///
  /// In ar, this message translates to:
  /// **'سيارة خاصة'**
  String get privateCar;

  /// No description provided for @taxiWhat.
  ///
  /// In ar, this message translates to:
  /// **'تعرفه من لونه'**
  String get taxiWhat;

  /// No description provided for @privateWhat.
  ///
  /// In ar, this message translates to:
  /// **'نريك لونها ولوحتها'**
  String get privateWhat;

  /// No description provided for @noteForCaptain.
  ///
  /// In ar, this message translates to:
  /// **'ملاحظة للكابتن'**
  String get noteForCaptain;

  /// No description provided for @cashToCaptain.
  ///
  /// In ar, this message translates to:
  /// **'نقدًا للكابتن'**
  String get cashToCaptain;

  /// No description provided for @whatShouldHeKnow.
  ///
  /// In ar, this message translates to:
  /// **'ماذا يجب أن يعرف؟'**
  String get whatShouldHeKnow;

  /// No description provided for @noteDoor.
  ///
  /// In ar, this message translates to:
  /// **'أنا عند الباب الخلفي'**
  String get noteDoor;

  /// No description provided for @noteThings.
  ///
  /// In ar, this message translates to:
  /// **'معي أغراض كثيرة'**
  String get noteThings;

  /// No description provided for @noteElder.
  ///
  /// In ar, this message translates to:
  /// **'معي كبير في السن'**
  String get noteElder;

  /// No description provided for @done.
  ///
  /// In ar, this message translates to:
  /// **'تمام'**
  String get done;

  /// No description provided for @pullToOrder.
  ///
  /// In ar, this message translates to:
  /// **'اسحب لتطلب'**
  String get pullToOrder;

  /// No description provided for @sendingOrder.
  ///
  /// In ar, this message translates to:
  /// **'نرسل طلبك'**
  String get sendingOrder;

  /// No description provided for @countingPrice.
  ///
  /// In ar, this message translates to:
  /// **'نحسب السعر'**
  String get countingPrice;

  /// No description provided for @waitingForPrice.
  ///
  /// In ar, this message translates to:
  /// **'ننتظر السعر'**
  String get waitingForPrice;

  /// No description provided for @chooseNearer.
  ///
  /// In ar, this message translates to:
  /// **'اختر وجهة أقرب'**
  String get chooseNearer;

  /// No description provided for @ordersStand.
  ///
  /// In ar, this message translates to:
  /// **'الطلبات متوقفة'**
  String get ordersStand;

  /// No description provided for @noPrice.
  ///
  /// In ar, this message translates to:
  /// **'لم نحسب السعر. لا نطلب لك سيارة قبل أن تراه.'**
  String get noPrice;

  /// No description provided for @outsideArea.
  ///
  /// In ar, this message translates to:
  /// **'هذا المكان خارج منطقتنا الآن. نوصل داخل أعزاز وقراها.'**
  String get outsideArea;

  /// No description provided for @outsideBothAreas.
  ///
  /// In ar, this message translates to:
  /// **'هذا المكان خارج منطقتنا الآن. نوصل داخل أعزاز وقراها، وبينها وبين حلب.'**
  String get outsideBothAreas;

  /// No description provided for @otherKindOfRide.
  ///
  /// In ar, this message translates to:
  /// **'هذه رحلة ثانية. أنهِ هذه أولًا، ثم اطلبها.'**
  String get otherKindOfRide;

  /// No description provided for @askingNear.
  ///
  /// In ar, this message translates to:
  /// **'نسأل: هل يوجد كابتن قربك في حلب؟'**
  String get askingNear;

  /// No description provided for @nothingOrderedYet.
  ///
  /// In ar, this message translates to:
  /// **'لم نطلب شيئًا بعد.'**
  String get nothingOrderedYet;

  /// No description provided for @priceWholeCar.
  ///
  /// In ar, this message translates to:
  /// **'السعر للسيارة كلها'**
  String get priceWholeCar;

  /// No description provided for @nobodyNear.
  ///
  /// In ar, this message translates to:
  /// **'لا سيارة قربك في حلب الآن'**
  String get nobodyNear;

  /// No description provided for @nobodyNearWhat.
  ///
  /// In ar, this message translates to:
  /// **'{type, select, taxi{سألنا عن تكسي أصفر فقط. كباتننا يعملون من أعزاز. لم نرسل طلبك.} other{سألنا عن سيارة خاصة فقط. كباتننا يعملون من أعزاز. لم نرسل طلبك.}}'**
  String nobodyNearWhat(String type);

  /// No description provided for @askForOtherCar.
  ///
  /// In ar, this message translates to:
  /// **'{type, select, taxi{اسأل عن تكسي أصفر} other{اسأل عن سيارة خاصة}}'**
  String askForOtherCar(String type);

  /// No description provided for @doorGone.
  ///
  /// In ar, this message translates to:
  /// **'لم يعد الباب الذي اخترته على القائمة. اخترنا بدلًا منه: {place}.'**
  String doorGone(Object place);

  /// No description provided for @callToLook.
  ///
  /// In ar, this message translates to:
  /// **'اتصل بنا لنبحث لك'**
  String get callToLook;

  /// No description provided for @askNearAgain.
  ///
  /// In ar, this message translates to:
  /// **'اسأل مرة ثانية'**
  String get askNearAgain;

  /// No description provided for @askedTooOften.
  ///
  /// In ar, this message translates to:
  /// **'سألت مرات كثيرة. انتظر دقيقة، ثم اسأل من جديد.'**
  String get askedTooOften;

  /// No description provided for @askedTooOftenToday.
  ///
  /// In ar, this message translates to:
  /// **'سألت مرات كثيرة اليوم. تستطيع أن تسأل من جديد {when}، أو اتصل بنا لنبحث لك.'**
  String askedTooOftenToday(Object when);

  /// No description provided for @askingNeedsNet.
  ///
  /// In ar, this message translates to:
  /// **'لا نعرف هل يوجد كابتن قربك. نسأل وحدنا حين يعود الإنترنت.'**
  String get askingNeedsNet;

  /// No description provided for @changeDestination.
  ///
  /// In ar, this message translates to:
  /// **'غيّر الوجهة'**
  String get changeDestination;

  /// No description provided for @changeStart.
  ///
  /// In ar, this message translates to:
  /// **'غيّر مكان الالتقاء'**
  String get changeStart;

  /// No description provided for @tooNear.
  ///
  /// In ar, this message translates to:
  /// **'وجهتك هي مكانك نفسه. اختر وجهة أخرى.'**
  String get tooNear;

  /// No description provided for @priceChanged.
  ///
  /// In ar, this message translates to:
  /// **'تغيّر السعر. راجعه ثم اسحب من جديد.'**
  String get priceChanged;

  /// No description provided for @stoppedButRide.
  ///
  /// In ar, this message translates to:
  /// **'أوقفنا الطلبات مؤقتًا: {reason, select, repair{نصلح عطلًا عندنا} roads_unsafe{الطرق غير آمنة الآن} storm{العاصفة شديدة} other{نعود قريبًا}}. رحلتك الجارية مستمرة.'**
  String stoppedButRide(String reason);

  /// No description provided for @stopped.
  ///
  /// In ar, this message translates to:
  /// **'أوقفنا الطلبات مؤقتًا: {reason, select, repair{نصلح عطلًا عندنا} roads_unsafe{الطرق غير آمنة الآن} storm{العاصفة شديدة} other{نعود قريبًا}}. جرّب لاحقًا.'**
  String stopped(String reason);

  /// No description provided for @findingYou.
  ///
  /// In ar, this message translates to:
  /// **'نحدّد مكانك'**
  String get findingYou;

  /// No description provided for @pricesRise.
  ///
  /// In ar, this message translates to:
  /// **'تتغيّر الأسعار يوم {day} الساعة {time}. السعر الذي تراه قبل الطلب هو ما تدفعه.'**
  String pricesRise(String day, String time);

  /// No description provided for @netStrip.
  ///
  /// In ar, this message translates to:
  /// **'بلا إنترنت. نعيد المحاولة وحدنا.'**
  String get netStrip;

  /// No description provided for @askingNearest.
  ///
  /// In ar, this message translates to:
  /// **'{count, plural, =1{نسأل أقرب كابتن إليك} =2{نسأل أقرب كابتنين إليك} few{نسأل أقرب {count} كباتن إليك} other{نسأل أقرب {count} كابتنًا إليك}}'**
  String askingNearest(int count);

  /// No description provided for @askingFurther.
  ///
  /// In ar, this message translates to:
  /// **'نسأل كباتن أبعد قليلًا'**
  String get askingFurther;

  /// No description provided for @answerSoon.
  ///
  /// In ar, this message translates to:
  /// **'نخبرك خلال دقيقة ونصف على الأكثر.'**
  String get answerSoon;

  /// No description provided for @answerWithin.
  ///
  /// In ar, this message translates to:
  /// **'نخبرك خلال {time} على الأكثر.'**
  String answerWithin(String time);

  /// No description provided for @orderOnItsWay.
  ///
  /// In ar, this message translates to:
  /// **'نرسل طلبك. نعيد المحاولة وحدنا.'**
  String get orderOnItsWay;

  /// No description provided for @orderOffline.
  ///
  /// In ar, this message translates to:
  /// **'نرسل طلبك وحدنا حين يعود الإنترنت. لا تطلب مرة ثانية.'**
  String get orderOffline;

  /// No description provided for @givingUpOffline.
  ///
  /// In ar, this message translates to:
  /// **'سجّلنا الإلغاء على هاتفك، ويصل حين يعود الإنترنت.'**
  String get givingUpOffline;

  /// No description provided for @doNotKnowOrder.
  ///
  /// In ar, this message translates to:
  /// **'لا نعرف هل وصل طلبك. نتأكد حين يعود الإنترنت.'**
  String get doNotKnowOrder;

  /// No description provided for @goOnTrying.
  ///
  /// In ar, this message translates to:
  /// **'أكمل المحاولة'**
  String get goOnTrying;

  /// No description provided for @cancelOrder.
  ///
  /// In ar, this message translates to:
  /// **'ألغِ الطلب'**
  String get cancelOrder;

  /// No description provided for @searchingOffline.
  ///
  /// In ar, this message translates to:
  /// **'وصلنا طلبك ونبحث لك. لا يصل الإلغاء حتى يعود الإنترنت.'**
  String get searchingOffline;

  /// No description provided for @cancelOrderQuestion.
  ///
  /// In ar, this message translates to:
  /// **'تلغي الطلب؟'**
  String get cancelOrderQuestion;

  /// No description provided for @cancelOrderWhat.
  ///
  /// In ar, this message translates to:
  /// **'ما زلنا نبحث لك، ولم يقبل أحد بعد. الإلغاء مجاني.'**
  String get cancelOrderWhat;

  /// No description provided for @yesCancelOrder.
  ///
  /// In ar, this message translates to:
  /// **'نعم، ألغِ الطلب'**
  String get yesCancelOrder;

  /// No description provided for @goOnSearching.
  ///
  /// In ar, this message translates to:
  /// **'أكمل البحث'**
  String get goOnSearching;

  /// No description provided for @withdrew.
  ///
  /// In ar, this message translates to:
  /// **'اعتذر {name}. نبحث لك عن كابتن آخر بالسعر نفسه.'**
  String withdrew(String name);

  /// No description provided for @withdrewNoName.
  ///
  /// In ar, this message translates to:
  /// **'اعتذر الكابتن. نبحث لك عن كابتن آخر بالسعر نفسه.'**
  String get withdrewNoName;

  /// No description provided for @rideAlready.
  ///
  /// In ar, this message translates to:
  /// **'عندك رحلة جارية. هذه هي.'**
  String get rideAlready;

  /// No description provided for @arrivesIn.
  ///
  /// In ar, this message translates to:
  /// **'يصل خلال {minutes}'**
  String arrivesIn(String minutes);

  /// No description provided for @comesSoon.
  ///
  /// In ar, this message translates to:
  /// **'الكابتن في الطريق إليك'**
  String get comesSoon;

  /// No description provided for @meetsYou.
  ///
  /// In ar, this message translates to:
  /// **'يلتقيك عند {place}'**
  String meetsYou(String place);

  /// No description provided for @meetsYouPin.
  ///
  /// In ar, this message translates to:
  /// **'يلتقيك عند المكان الذي حدّدته'**
  String get meetsYouPin;

  /// No description provided for @captainHere.
  ///
  /// In ar, this message translates to:
  /// **'وصل الكابتن'**
  String get captainHere;

  /// No description provided for @lookForPlate.
  ///
  /// In ar, this message translates to:
  /// **'ابحث عن اللوحة، ثم قل له الرمز.'**
  String get lookForPlate;

  /// No description provided for @youArriveIn.
  ///
  /// In ar, this message translates to:
  /// **'تصل خلال {minutes}'**
  String youArriveIn(String minutes);

  /// No description provided for @onTheWay.
  ///
  /// In ar, this message translates to:
  /// **'أنت في الطريق'**
  String get onTheWay;

  /// No description provided for @toPlace.
  ///
  /// In ar, this message translates to:
  /// **'إلى {place}'**
  String toPlace(String place);

  /// No description provided for @positionAgo.
  ///
  /// In ar, this message translates to:
  /// **'هذا مكان السيارة قبل {minutes}.'**
  String positionAgo(String minutes);

  /// No description provided for @positionUnknown.
  ///
  /// In ar, this message translates to:
  /// **'لا نعرف مكان السيارة الآن.'**
  String get positionUnknown;

  /// No description provided for @stillComing.
  ///
  /// In ar, this message translates to:
  /// **'الكابتن ما زال قادمًا.'**
  String get stillComing;

  /// No description provided for @rideGoesOn.
  ///
  /// In ar, this message translates to:
  /// **'رحلتك مستمرة.'**
  String get rideGoesOn;

  /// No description provided for @codeWorksOffline.
  ///
  /// In ar, this message translates to:
  /// **'الكابتن عندك. الرمز محفوظ على هاتفك ويعمل.'**
  String get codeWorksOffline;

  /// No description provided for @plate.
  ///
  /// In ar, this message translates to:
  /// **'رقم اللوحة'**
  String get plate;

  /// No description provided for @carWords.
  ///
  /// In ar, this message translates to:
  /// **'{type}، {model}، {colour}'**
  String carWords(String type, String model, String colour);

  /// No description provided for @lockedPrice.
  ///
  /// In ar, this message translates to:
  /// **'السعر المقفل'**
  String get lockedPrice;

  /// No description provided for @inCash.
  ///
  /// In ar, this message translates to:
  /// **'{amount}، نقدًا'**
  String inCash(String amount);

  /// No description provided for @startCode.
  ///
  /// In ar, this message translates to:
  /// **'رمز البدء'**
  String get startCode;

  /// No description provided for @startCodeWhat.
  ///
  /// In ar, this message translates to:
  /// **'قله للكابتن بعد أن تركب'**
  String get startCodeWhat;

  /// No description provided for @startCodeSaid.
  ///
  /// In ar, this message translates to:
  /// **'رمز البدء {digits}. قله للكابتن بعد أن تركب'**
  String startCodeSaid(String digits);

  /// No description provided for @cancelRide.
  ///
  /// In ar, this message translates to:
  /// **'ألغِ الرحلة'**
  String get cancelRide;

  /// No description provided for @cancelRideQuestion.
  ///
  /// In ar, this message translates to:
  /// **'تلغي الرحلة؟'**
  String get cancelRideQuestion;

  /// No description provided for @cancelRideWhat.
  ///
  /// In ar, this message translates to:
  /// **'{name} في الطريق إليك ويصل خلال {minutes}. الإلغاء مجاني.'**
  String cancelRideWhat(String name, String minutes);

  /// No description provided for @cancelRideThere.
  ///
  /// In ar, this message translates to:
  /// **'{name} في الطريق إليك. الإلغاء مجاني.'**
  String cancelRideThere(String name);

  /// No description provided for @cancelRideHere.
  ///
  /// In ar, this message translates to:
  /// **'{name} ينتظرك عند مكان الالتقاء. الإلغاء مجاني.'**
  String cancelRideHere(String name);

  /// No description provided for @yesCancelRide.
  ///
  /// In ar, this message translates to:
  /// **'نعم، ألغِ الرحلة'**
  String get yesCancelRide;

  /// No description provided for @noIWait.
  ///
  /// In ar, this message translates to:
  /// **'لا، أنتظره'**
  String get noIWait;

  /// No description provided for @wrongCodeTyped.
  ///
  /// In ar, this message translates to:
  /// **'كتب الكابتن رمزًا غير صحيح. هل أنت في سيارته؟'**
  String get wrongCodeTyped;

  /// No description provided for @yesInHisCar.
  ///
  /// In ar, this message translates to:
  /// **'نعم، أنا معه'**
  String get yesInHisCar;

  /// No description provided for @notInHisCar.
  ///
  /// In ar, this message translates to:
  /// **'لا، لست معه'**
  String get notInHisCar;

  /// No description provided for @wrongRideKept.
  ///
  /// In ar, this message translates to:
  /// **'سجّلنا أنك لم تكن في سيارته. نراجع الرحلة.'**
  String get wrongRideKept;

  /// No description provided for @whereNow.
  ///
  /// In ar, this message translates to:
  /// **'إلى أين الآن؟'**
  String get whereNow;

  /// No description provided for @newDestination.
  ///
  /// In ar, this message translates to:
  /// **'وجهتك الجديدة'**
  String get newDestination;

  /// No description provided for @newDestinationExample.
  ///
  /// In ar, this message translates to:
  /// **'سوق، مشفى، دوار'**
  String get newDestinationExample;

  /// No description provided for @insteadOf.
  ///
  /// In ar, this message translates to:
  /// **'بدل {amount}. يشمل الطريق الذي قطعته والباقي.'**
  String insteadOf(String amount);

  /// No description provided for @agreeTo.
  ///
  /// In ar, this message translates to:
  /// **'موافق على {amount}'**
  String agreeTo(String amount);

  /// No description provided for @keepDestination.
  ///
  /// In ar, this message translates to:
  /// **'أبقِ وجهتي'**
  String get keepDestination;

  /// No description provided for @destinationChanged.
  ///
  /// In ar, this message translates to:
  /// **'تغيّرت الوجهة إلى {place}، والسعر {amount}.'**
  String destinationChanged(String place, String amount);

  /// No description provided for @captainUnreachable.
  ///
  /// In ar, this message translates to:
  /// **'لا يصل الخبر إلى الكابتن الآن. جرّب بعد قليل.'**
  String get captainUnreachable;

  /// No description provided for @sloganStart.
  ///
  /// In ar, this message translates to:
  /// **'نوينا…'**
  String get sloganStart;

  /// No description provided for @sloganEnd.
  ///
  /// In ar, this message translates to:
  /// **'ووصلنا'**
  String get sloganEnd;

  /// No description provided for @price.
  ///
  /// In ar, this message translates to:
  /// **'السعر'**
  String get price;

  /// No description provided for @captainReceived.
  ///
  /// In ar, this message translates to:
  /// **'استلم الكابتن'**
  String get captainReceived;

  /// No description provided for @rideNumber.
  ///
  /// In ar, this message translates to:
  /// **'رحلة رقم'**
  String get rideNumber;

  /// No description provided for @theCaptain.
  ///
  /// In ar, this message translates to:
  /// **'الكابتن'**
  String get theCaptain;

  /// No description provided for @timeOfRide.
  ///
  /// In ar, this message translates to:
  /// **'الوقت'**
  String get timeOfRide;

  /// No description provided for @fromTo.
  ///
  /// In ar, this message translates to:
  /// **'{from} إلى {to}'**
  String fromTo(String from, String to);

  /// No description provided for @receiptOffline.
  ///
  /// In ar, this message translates to:
  /// **'لا إنترنت الآن. هذا وصلك المحفوظ على هاتفك.'**
  String get receiptOffline;

  /// No description provided for @otherAmount.
  ///
  /// In ar, this message translates to:
  /// **'كتب الكابتن مبلغًا مختلفًا عن السعر.'**
  String get otherAmount;

  /// No description provided for @otherAmountCall.
  ///
  /// In ar, this message translates to:
  /// **'ليس صحيحًا؟ اتصل بنا'**
  String get otherAmountCall;

  /// No description provided for @stoppedBefore.
  ///
  /// In ar, this message translates to:
  /// **'توقفت الرحلة قبل الوجهة'**
  String get stoppedBefore;

  /// No description provided for @why.
  ///
  /// In ar, this message translates to:
  /// **'السبب'**
  String get why;

  /// No description provided for @youWantedOut.
  ///
  /// In ar, this message translates to:
  /// **'طلبت النزول هنا'**
  String get youWantedOut;

  /// No description provided for @carBroke.
  ///
  /// In ar, this message translates to:
  /// **'تعطلت السيارة'**
  String get carBroke;

  /// No description provided for @drivenPrice.
  ///
  /// In ar, this message translates to:
  /// **'سعر الطريق المقطوع'**
  String get drivenPrice;

  /// No description provided for @saidYouWantedOut.
  ///
  /// In ar, this message translates to:
  /// **'قال الكابتن إنك طلبت النزول هنا. تدفع سعر الطريق المقطوع فقط.'**
  String get saidYouWantedOut;

  /// No description provided for @notTrue.
  ///
  /// In ar, this message translates to:
  /// **'هذا غير صحيح'**
  String get notTrue;

  /// No description provided for @didYouWantOut.
  ///
  /// In ar, this message translates to:
  /// **'قال الكابتن إنك طلبت النزول هنا. هل هذا صحيح؟ إن لم تطلبه، نراجع الرحلة ونتصل بك.'**
  String get didYouWantOut;

  /// No description provided for @skipQuestion.
  ///
  /// In ar, this message translates to:
  /// **'تخطّي السؤال'**
  String get skipQuestion;

  /// No description provided for @agreedPrice.
  ///
  /// In ar, this message translates to:
  /// **'السعر المتفق عليه'**
  String get agreedPrice;

  /// No description provided for @priceAfterStop.
  ///
  /// In ar, this message translates to:
  /// **'السعر بعد النزول'**
  String get priceAfterStop;

  /// No description provided for @yesWantedOut.
  ///
  /// In ar, this message translates to:
  /// **'نعم، طلبت النزول'**
  String get yesWantedOut;

  /// No description provided for @noNotWantedOut.
  ///
  /// In ar, this message translates to:
  /// **'لا، لم أطلب ذلك'**
  String get noNotWantedOut;

  /// No description provided for @wantedOutKept.
  ///
  /// In ar, this message translates to:
  /// **'شكرًا. سجّلنا جوابك.'**
  String get wantedOutKept;

  /// No description provided for @objectionKept.
  ///
  /// In ar, this message translates to:
  /// **'سجّلنا اعتراضك مع مكان التوقف ووقته. نراجعه ونتصل بك.'**
  String get objectionKept;

  /// No description provided for @noCar.
  ///
  /// In ar, this message translates to:
  /// **'لا توجد سيارة الآن'**
  String get noCar;

  /// No description provided for @noCarWhat.
  ///
  /// In ar, this message translates to:
  /// **'سألنا كل الكباتن القريبين ولم يقبل أحد. لم تُسجّل عليك أي أجرة.'**
  String get noCarWhat;

  /// No description provided for @tryAgain.
  ///
  /// In ar, this message translates to:
  /// **'حاول مرة ثانية'**
  String get tryAgain;

  /// No description provided for @tryPrivate.
  ///
  /// In ar, this message translates to:
  /// **'جرّب سيارة خاصة'**
  String get tryPrivate;

  /// No description provided for @callToOrder.
  ///
  /// In ar, this message translates to:
  /// **'اتصل بنا لنطلب لك'**
  String get callToOrder;

  /// No description provided for @callUs.
  ///
  /// In ar, this message translates to:
  /// **'اتصل بنا'**
  String get callUs;

  /// No description provided for @noShow.
  ///
  /// In ar, this message translates to:
  /// **'انتظرك الكابتن ثم ذهب'**
  String get noShow;

  /// No description provided for @noShowWhat.
  ///
  /// In ar, this message translates to:
  /// **'انتظر {minutes} عند مكان الالتقاء. لا تدفع شيئًا.'**
  String noShowWhat(String minutes);

  /// No description provided for @orderNew.
  ///
  /// In ar, this message translates to:
  /// **'اطلب من جديد'**
  String get orderNew;

  /// No description provided for @rideStopped.
  ///
  /// In ar, this message translates to:
  /// **'أوقفنا الرحلة، ولا تدفع شيئًا'**
  String get rideStopped;

  /// No description provided for @rideStoppedWhat.
  ///
  /// In ar, this message translates to:
  /// **'سجّلنا ما حدث لنراجعه مع الكابتن.'**
  String get rideStoppedWhat;

  /// No description provided for @rideCancelled.
  ///
  /// In ar, this message translates to:
  /// **'ألغيت الرحلة، ولا تدفع شيئًا'**
  String get rideCancelled;

  /// No description provided for @rideCancelledWhat.
  ///
  /// In ar, this message translates to:
  /// **'لم تُسجّل عليك أي أجرة.'**
  String get rideCancelledWhat;

  /// No description provided for @brokenCar.
  ///
  /// In ar, this message translates to:
  /// **'توقفت الرحلة، ولا تدفع شيئًا'**
  String get brokenCar;

  /// No description provided for @brokenCarWhat.
  ///
  /// In ar, this message translates to:
  /// **'أخبرنا الكابتن أن السيارة تعطلت. نعتذر منك.'**
  String get brokenCarWhat;

  /// No description provided for @orderFromHere.
  ///
  /// In ar, this message translates to:
  /// **'اطلب سيارة من هنا'**
  String get orderFromHere;

  /// No description provided for @notNeeded.
  ///
  /// In ar, this message translates to:
  /// **'لا أحتاج'**
  String get notNeeded;

  /// No description provided for @lookingForCaptain.
  ///
  /// In ar, this message translates to:
  /// **'نبحث لك عن كابتن'**
  String get lookingForCaptain;

  /// No description provided for @nameArrivesIn.
  ///
  /// In ar, this message translates to:
  /// **'{name} يصل خلال {minutes}'**
  String nameArrivesIn(String name, String minutes);

  /// No description provided for @nameOnTheWay.
  ///
  /// In ar, this message translates to:
  /// **'{name} في الطريق إليك'**
  String nameOnTheWay(String name);

  /// No description provided for @nameWaits.
  ///
  /// In ar, this message translates to:
  /// **'{name} ينتظرك، {plate}'**
  String nameWaits(String name, String plate);

  /// No description provided for @onTheWayAbout.
  ///
  /// In ar, this message translates to:
  /// **'في الطريق، نحو {minutes}'**
  String onTheWayAbout(String minutes);

  /// No description provided for @backToRide.
  ///
  /// In ar, this message translates to:
  /// **'ارجع إلى رحلتك'**
  String get backToRide;

  /// No description provided for @noRides.
  ///
  /// In ar, this message translates to:
  /// **'لا رحلات بعد'**
  String get noRides;

  /// No description provided for @noRidesWhat.
  ///
  /// In ar, this message translates to:
  /// **'كل رحلة تكملها تجدها هنا مع وصلها.'**
  String get noRidesWhat;

  /// No description provided for @firstRide.
  ///
  /// In ar, this message translates to:
  /// **'اطلب أول رحلة'**
  String get firstRide;

  /// No description provided for @ridesOffline.
  ///
  /// In ar, this message translates to:
  /// **'هذه رحلاتك المحفوظة على هاتفك.'**
  String get ridesOffline;

  /// No description provided for @ridesFailed.
  ///
  /// In ar, this message translates to:
  /// **'لم تصل رحلاتك.'**
  String get ridesFailed;

  /// No description provided for @olderRides.
  ///
  /// In ar, this message translates to:
  /// **'الأقدم'**
  String get olderRides;

  /// No description provided for @cancelledRide.
  ///
  /// In ar, this message translates to:
  /// **'{when}، ملغاة'**
  String cancelledRide(String when);

  /// No description provided for @stoppedRide.
  ///
  /// In ar, this message translates to:
  /// **'{when}، لم تكتمل'**
  String stoppedRide(String when);

  /// No description provided for @rideOnNow.
  ///
  /// In ar, this message translates to:
  /// **'{when}، جارية الآن'**
  String rideOnNow(String when);

  /// No description provided for @rideOf.
  ///
  /// In ar, this message translates to:
  /// **'رحلة {when}'**
  String rideOf(String when);

  /// No description provided for @today.
  ///
  /// In ar, this message translates to:
  /// **'اليوم'**
  String get today;

  /// No description provided for @yesterday.
  ///
  /// In ar, this message translates to:
  /// **'أمس'**
  String get yesterday;

  /// No description provided for @dateAndTime.
  ///
  /// In ar, this message translates to:
  /// **'{date}، الساعة {time}'**
  String dateAndTime(String date, String time);

  /// No description provided for @dayAndTime.
  ///
  /// In ar, this message translates to:
  /// **'{day} {time}'**
  String dayAndTime(String day, String time);

  /// No description provided for @weekday.
  ///
  /// In ar, this message translates to:
  /// **'{day, select, d1{الاثنين} d2{الثلاثاء} d3{الأربعاء} d4{الخميس} d5{الجمعة} d6{السبت} d7{الأحد} other{}}'**
  String weekday(String day);

  /// No description provided for @orderAgain.
  ///
  /// In ar, this message translates to:
  /// **'اطلبها مرة ثانية'**
  String get orderAgain;

  /// No description provided for @youCancelled.
  ///
  /// In ar, this message translates to:
  /// **'ألغيتها أنت، بلا أجرة.'**
  String get youCancelled;

  /// No description provided for @captainCancelled.
  ///
  /// In ar, this message translates to:
  /// **'أوقفها الكابتن، بلا أجرة.'**
  String get captainCancelled;

  /// No description provided for @nobodyAccepted.
  ///
  /// In ar, this message translates to:
  /// **'لم يقبلها أحد، بلا أجرة.'**
  String get nobodyAccepted;

  /// No description provided for @captainLeft.
  ///
  /// In ar, this message translates to:
  /// **'انتظرك الكابتن ثم ذهب، بلا أجرة.'**
  String get captainLeft;

  /// No description provided for @receivedCash.
  ///
  /// In ar, this message translates to:
  /// **'{amount} نقدًا'**
  String receivedCash(String amount);

  /// No description provided for @howCanWeHelp.
  ///
  /// In ar, this message translates to:
  /// **'كيف نساعدك؟'**
  String get howCanWeHelp;

  /// No description provided for @lastRide.
  ///
  /// In ar, this message translates to:
  /// **'رحلتك الأخيرة، {when}'**
  String lastRide(String when);

  /// No description provided for @openItsReceipt.
  ///
  /// In ar, this message translates to:
  /// **'افتح وصلها'**
  String get openItsReceipt;

  /// No description provided for @questions.
  ///
  /// In ar, this message translates to:
  /// **'أسئلة متكررة'**
  String get questions;

  /// No description provided for @howPrice.
  ///
  /// In ar, this message translates to:
  /// **'كيف يُحسب السعر؟'**
  String get howPrice;

  /// No description provided for @howPriceAnswer.
  ///
  /// In ar, this message translates to:
  /// **'فتح، ثم سعر للكيلومتر وللدقيقة. تراه قبل الطلب ولا يتغيّر بسبب الزحام أو طريق أطول.'**
  String get howPriceAnswer;

  /// No description provided for @whenPrice.
  ///
  /// In ar, this message translates to:
  /// **'متى يتغيّر السعر؟'**
  String get whenPrice;

  /// No description provided for @whenPriceAnswer.
  ///
  /// In ar, this message translates to:
  /// **'إن غيّرت الوجهة في الطريق، وترى السعر الجديد وتوافق عليه قبل أن يتغيّر شيء. ويزيد قليلًا إن انتظرك الكابتن طويلًا، كما تقرأ في «متى يزيد السعر؟» قبل الطلب.'**
  String get whenPriceAnswer;

  /// No description provided for @whatCode.
  ///
  /// In ar, this message translates to:
  /// **'ما رمز البدء؟'**
  String get whatCode;

  /// No description provided for @whatCodeAnswer.
  ///
  /// In ar, this message translates to:
  /// **'أربعة أرقام تقولها للكابتن بعد أن تركب، لتتأكدا أنكما في الرحلة الصحيحة.'**
  String get whatCodeAnswer;

  /// No description provided for @howPay.
  ///
  /// In ar, this message translates to:
  /// **'كيف أدفع؟'**
  String get howPay;

  /// No description provided for @howPayAnswer.
  ///
  /// In ar, this message translates to:
  /// **'نقدًا للكابتن عند الوصول. تجد المبلغ على وصلك.'**
  String get howPayAnswer;

  /// No description provided for @open.
  ///
  /// In ar, this message translates to:
  /// **'مفتوح'**
  String get open;

  /// No description provided for @shut.
  ///
  /// In ar, this message translates to:
  /// **'مغلق'**
  String get shut;

  /// No description provided for @myPlaces.
  ///
  /// In ar, this message translates to:
  /// **'أماكني'**
  String get myPlaces;

  /// No description provided for @homeAndWork.
  ///
  /// In ar, this message translates to:
  /// **'البيت والعمل'**
  String get homeAndWork;

  /// No description provided for @myRidesReceipts.
  ///
  /// In ar, this message translates to:
  /// **'رحلاتي ووصولاتها'**
  String get myRidesReceipts;

  /// No description provided for @theApp.
  ///
  /// In ar, this message translates to:
  /// **'التطبيق'**
  String get theApp;

  /// No description provided for @nightLook.
  ///
  /// In ar, this message translates to:
  /// **'الوضع الليلي'**
  String get nightLook;

  /// No description provided for @aboutApp.
  ///
  /// In ar, this message translates to:
  /// **'حول التطبيق'**
  String get aboutApp;

  /// No description provided for @myDetails.
  ///
  /// In ar, this message translates to:
  /// **'بياناتي'**
  String get myDetails;

  /// No description provided for @addPhoto.
  ///
  /// In ar, this message translates to:
  /// **'أضف صورة'**
  String get addPhoto;

  /// No description provided for @changePhoto.
  ///
  /// In ar, this message translates to:
  /// **'غيّر الصورة'**
  String get changePhoto;

  /// No description provided for @yourPhoto.
  ///
  /// In ar, this message translates to:
  /// **'صورتك'**
  String get yourPhoto;

  /// No description provided for @photoWhy.
  ///
  /// In ar, this message translates to:
  /// **'تظهر في حسابك أنت. اختيارية، وتحذفها متى شئت.'**
  String get photoWhy;

  /// No description provided for @takePhoto.
  ///
  /// In ar, this message translates to:
  /// **'التقط صورة'**
  String get takePhoto;

  /// No description provided for @fromPhotos.
  ///
  /// In ar, this message translates to:
  /// **'اختر من الصور'**
  String get fromPhotos;

  /// No description provided for @deletePhoto.
  ///
  /// In ar, this message translates to:
  /// **'احذف الصورة'**
  String get deletePhoto;

  /// No description provided for @photoFailed.
  ///
  /// In ar, this message translates to:
  /// **'لم نستطع قراءة هذه الصورة. اختر صورة أخرى.'**
  String get photoFailed;

  /// No description provided for @cameraShut.
  ///
  /// In ar, this message translates to:
  /// **'لم يفتح الهاتف الكاميرا أو الصور. اسمح لنوينا بها من إعدادات الهاتف.'**
  String get cameraShut;

  /// No description provided for @numberOfSignIn.
  ///
  /// In ar, this message translates to:
  /// **'رقم الدخول. تغييره يحتاج رمزًا جديدًا'**
  String get numberOfSignIn;

  /// No description provided for @forSeats.
  ///
  /// In ar, this message translates to:
  /// **'لترتيب مقاعد البولمان'**
  String get forSeats;

  /// No description provided for @forTravel.
  ///
  /// In ar, this message translates to:
  /// **'للسفر والعمرة'**
  String get forTravel;

  /// No description provided for @addBirthDate.
  ///
  /// In ar, this message translates to:
  /// **'أضف تاريخ ميلادك'**
  String get addBirthDate;

  /// No description provided for @save.
  ///
  /// In ar, this message translates to:
  /// **'احفظ'**
  String get save;

  /// No description provided for @saved.
  ///
  /// In ar, this message translates to:
  /// **'حُفظت بياناتك.'**
  String get saved;

  /// No description provided for @changeNumberQuestion.
  ///
  /// In ar, this message translates to:
  /// **'تغيّر رقمك؟'**
  String get changeNumberQuestion;

  /// No description provided for @changeNumberWhat.
  ///
  /// In ar, this message translates to:
  /// **'نرسل رمزًا إلى الرقم الجديد. تبقى رحلاتك وحسابك كما هي.'**
  String get changeNumberWhat;

  /// No description provided for @writeNewNumber.
  ///
  /// In ar, this message translates to:
  /// **'اكتب الرقم الجديد'**
  String get writeNewNumber;

  /// No description provided for @newNumber.
  ///
  /// In ar, this message translates to:
  /// **'رقمك الجديد'**
  String get newNumber;

  /// No description provided for @newNumberWhat.
  ///
  /// In ar, this message translates to:
  /// **'نرسل إليه رمزًا لنتأكد أنه لك.'**
  String get newNumberWhat;

  /// No description provided for @numberTaken.
  ///
  /// In ar, this message translates to:
  /// **'هذا الرقم لحساب آخر في نوينا. اكتب رقمًا غيره، أو اتصل بنا.'**
  String get numberTaken;

  /// No description provided for @sameNumber.
  ///
  /// In ar, this message translates to:
  /// **'هذا رقمك الحالي'**
  String get sameNumber;

  /// No description provided for @numberChanged.
  ///
  /// In ar, this message translates to:
  /// **'تغيّر رقمك إلى {number}.'**
  String numberChanged(String number);

  /// No description provided for @notSetYet.
  ///
  /// In ar, this message translates to:
  /// **'لم تحدّده بعد'**
  String get notSetYet;

  /// No description provided for @placesOffline.
  ///
  /// In ar, this message translates to:
  /// **'هذه أماكنك المحفوظة. تغييرها يحتاج إنترنت.'**
  String get placesOffline;

  /// No description provided for @placesPrivate.
  ///
  /// In ar, this message translates to:
  /// **'يراها هاتفك وحسابك فقط. لا يراها الكابتن.'**
  String get placesPrivate;

  /// No description provided for @addPlace.
  ///
  /// In ar, this message translates to:
  /// **'أضف مكانًا'**
  String get addPlace;

  /// No description provided for @changePlace.
  ///
  /// In ar, this message translates to:
  /// **'غيّر المكان'**
  String get changePlace;

  /// No description provided for @deletePlace.
  ///
  /// In ar, this message translates to:
  /// **'احذف المكان'**
  String get deletePlace;

  /// No description provided for @goThere.
  ///
  /// In ar, this message translates to:
  /// **'اذهب إليه'**
  String get goThere;

  /// No description provided for @tooManyPlaces.
  ///
  /// In ar, this message translates to:
  /// **'حفظت كل ما يتسع له حسابك. احذف مكانًا لتضيف غيره.'**
  String get tooManyPlaces;

  /// No description provided for @slogan.
  ///
  /// In ar, this message translates to:
  /// **'نوينا… ووصلنا'**
  String get slogan;

  /// No description provided for @version.
  ///
  /// In ar, this message translates to:
  /// **'الإصدار {number}'**
  String version(String number);

  /// No description provided for @legal.
  ///
  /// In ar, this message translates to:
  /// **'قانوني'**
  String get legal;

  /// No description provided for @privacyAndData.
  ///
  /// In ar, this message translates to:
  /// **'خصوصيتك وبياناتك'**
  String get privacyAndData;

  /// No description provided for @madeWith.
  ///
  /// In ar, this message translates to:
  /// **'صنعناه بمساعدة'**
  String get madeWith;

  /// No description provided for @osm.
  ///
  /// In ar, this message translates to:
  /// **'مساهمو OpenStreetMap'**
  String get osm;

  /// No description provided for @icons.
  ///
  /// In ar, this message translates to:
  /// **'الأيقونات'**
  String get icons;

  /// No description provided for @solar.
  ///
  /// In ar, this message translates to:
  /// **'Solar من {maker}'**
  String solar(String maker);

  /// No description provided for @fontAndSoftware.
  ///
  /// In ar, this message translates to:
  /// **'الخط والبرامج'**
  String get fontAndSoftware;

  /// No description provided for @alexandriaAndMore.
  ///
  /// In ar, this message translates to:
  /// **'Alexandria وبرامج مفتوحة أخرى'**
  String get alexandriaAndMore;

  /// No description provided for @licences.
  ///
  /// In ar, this message translates to:
  /// **'الرخص'**
  String get licences;

  /// No description provided for @licencesWhat.
  ///
  /// In ar, this message translates to:
  /// **'نص كل رخصة كما كتبه أصحابها.'**
  String get licencesWhat;

  /// No description provided for @tabWork.
  ///
  /// In ar, this message translates to:
  /// **'العمل'**
  String get tabWork;

  /// No description provided for @prepareTitle.
  ///
  /// In ar, this message translates to:
  /// **'جهّز هاتفك للعمل'**
  String get prepareTitle;

  /// No description provided for @prepareWhy.
  ///
  /// In ar, this message translates to:
  /// **'مرة واحدة فقط، حتى لا يفوتك طلب.'**
  String get prepareWhy;

  /// No description provided for @isPhoneReady.
  ///
  /// In ar, this message translates to:
  /// **'هاتفي جاهز؟'**
  String get isPhoneReady;

  /// No description provided for @isPhoneReadyWhy.
  ///
  /// In ar, this message translates to:
  /// **'إن لم تصلك طلبات، فابدأ من هنا.'**
  String get isPhoneReadyWhy;

  /// No description provided for @allowLocation.
  ///
  /// In ar, this message translates to:
  /// **'الموقع، دائمًا'**
  String get allowLocation;

  /// No description provided for @allowLocationWhy.
  ///
  /// In ar, this message translates to:
  /// **'لنرسل إليك أقرب الطلبات والشاشة مطفأة'**
  String get allowLocationWhy;

  /// No description provided for @allowAlwaysHow.
  ///
  /// In ar, this message translates to:
  /// **'بقيت خطوة: اضغط «اسمح»، ثم اختر «السماح طوال الوقت» أو «دائمًا»، وارجع.'**
  String get allowAlwaysHow;

  /// No description provided for @allowNotifications.
  ///
  /// In ar, this message translates to:
  /// **'الإشعارات'**
  String get allowNotifications;

  /// No description provided for @allowNotificationsWhy.
  ///
  /// In ar, this message translates to:
  /// **'ليرن هاتفك حين يصل طلب'**
  String get allowNotificationsWhy;

  /// No description provided for @allowBattery.
  ///
  /// In ar, this message translates to:
  /// **'العمل في الخلفية'**
  String get allowBattery;

  /// No description provided for @allowBatteryWhy.
  ///
  /// In ar, this message translates to:
  /// **'بعض الهواتف توقف التطبيق لتوفير البطارية'**
  String get allowBatteryWhy;

  /// No description provided for @allow.
  ///
  /// In ar, this message translates to:
  /// **'اسمح'**
  String get allow;

  /// No description provided for @phoneReady.
  ///
  /// In ar, this message translates to:
  /// **'هاتفي جاهز'**
  String get phoneReady;

  /// No description provided for @allowBothFirst.
  ///
  /// In ar, this message translates to:
  /// **'اسمح بالموقع والإشعارات'**
  String get allowBothFirst;

  /// No description provided for @allowLocationFirst.
  ///
  /// In ar, this message translates to:
  /// **'اسمح بالموقع أولًا'**
  String get allowLocationFirst;

  /// No description provided for @allowNotificationsFirst.
  ///
  /// In ar, this message translates to:
  /// **'اسمح بالإشعارات أولًا'**
  String get allowNotificationsFirst;

  /// No description provided for @batteryLater.
  ///
  /// In ar, this message translates to:
  /// **'إن لم تسمح بالعمل في الخلفية، فقد يوقف هاتفك التطبيق ولا يرن.'**
  String get batteryLater;

  /// No description provided for @tryRing.
  ///
  /// In ar, this message translates to:
  /// **'جرّب صوت الطلب'**
  String get tryRing;

  /// No description provided for @ringTried.
  ///
  /// In ar, this message translates to:
  /// **'هكذا يرن هاتفك حين يصل طلب، حتى وهو مقفل.'**
  String get ringTried;

  /// No description provided for @offWork.
  ///
  /// In ar, this message translates to:
  /// **'أنت خارج العمل'**
  String get offWork;

  /// No description provided for @offWorkWhat.
  ///
  /// In ar, this message translates to:
  /// **'لا تصلك طلبات، ولا نعرف مكانك.'**
  String get offWorkWhat;

  /// No description provided for @locationOff.
  ///
  /// In ar, this message translates to:
  /// **'الموقع مغلق. بدونه لا نعرف أقرب الطلبات إليك.'**
  String get locationOff;

  /// No description provided for @startWork.
  ///
  /// In ar, this message translates to:
  /// **'ابدأ العمل'**
  String get startWork;

  /// No description provided for @turnOnLocationFirst.
  ///
  /// In ar, this message translates to:
  /// **'شغّل الموقع أولًا'**
  String get turnOnLocationFirst;

  /// No description provided for @mayNotRing.
  ///
  /// In ar, this message translates to:
  /// **'قد لا يرن هاتفك. الإشعارات غير مسموحة.'**
  String get mayNotRing;

  /// No description provided for @mayStop.
  ///
  /// In ar, this message translates to:
  /// **'قد لا يرن هاتفك. الإشعارات مسموحة، لكن الهاتف قد يوقف التطبيق في الخلفية.'**
  String get mayStop;

  /// No description provided for @mayNotFind.
  ///
  /// In ar, this message translates to:
  /// **'قد لا يرن هاتفك والشاشة مطفأة. اسمح بالموقع دائمًا، لا أثناء الاستخدام فقط.'**
  String get mayNotFind;

  /// No description provided for @prepareIt.
  ///
  /// In ar, this message translates to:
  /// **'جهّز هاتفي'**
  String get prepareIt;

  /// No description provided for @followedAtWork.
  ///
  /// In ar, this message translates to:
  /// **'أثناء العمل نعرف مكان سيارتك، حتى والشاشة مطفأة. ونتوقف حين توقف العمل.'**
  String get followedAtWork;

  /// No description provided for @carAndColour.
  ///
  /// In ar, this message translates to:
  /// **'{model}، {type}'**
  String carAndColour(String model, String type);

  /// No description provided for @plateIs.
  ///
  /// In ar, this message translates to:
  /// **'لوحة {plate}'**
  String plateIs(String plate);

  /// No description provided for @atWork.
  ///
  /// In ar, this message translates to:
  /// **'في العمل'**
  String get atWork;

  /// No description provided for @atWorkLong.
  ///
  /// In ar, this message translates to:
  /// **'أنت في العمل'**
  String get atWorkLong;

  /// No description provided for @ringsWhenOrder.
  ///
  /// In ar, this message translates to:
  /// **'يرن هاتفك حين يصل طلب.'**
  String get ringsWhenOrder;

  /// No description provided for @sendsLastRide.
  ///
  /// In ar, this message translates to:
  /// **'نرسل رحلتك الأخيرة'**
  String get sendsLastRide;

  /// No description provided for @placeUnknownNow.
  ///
  /// In ar, this message translates to:
  /// **'أنت خارج العمل، ولا نعرف مكانك.'**
  String get placeUnknownNow;

  /// No description provided for @unknownPlace.
  ///
  /// In ar, this message translates to:
  /// **'لا نعرف مكانك'**
  String get unknownPlace;

  /// No description provided for @locationOffAtWork.
  ///
  /// In ar, this message translates to:
  /// **'الموقع مغلق، فلا تصلك طلبات.'**
  String get locationOffAtWork;

  /// No description provided for @backToWorkAlone.
  ///
  /// In ar, this message translates to:
  /// **'لا تصلك طلبات حتى يعود الإنترنت. بعدها نعيدك إلى العمل تلقائيًا.'**
  String get backToWorkAlone;

  /// No description provided for @waitForNext.
  ///
  /// In ar, this message translates to:
  /// **'تنتظر الطلب التالي'**
  String get waitForNext;

  /// No description provided for @findingPlace.
  ///
  /// In ar, this message translates to:
  /// **'نحدّد مكانك. بعدها تصلك الطلبات.'**
  String get findingPlace;

  /// No description provided for @stopWork.
  ///
  /// In ar, this message translates to:
  /// **'أوقف العمل'**
  String get stopWork;

  /// No description provided for @receivedToday.
  ///
  /// In ar, this message translates to:
  /// **'استلمت اليوم'**
  String get receivedToday;

  /// No description provided for @ridesToday.
  ///
  /// In ar, this message translates to:
  /// **'رحلاتك اليوم'**
  String get ridesToday;

  /// No description provided for @offerTaken.
  ///
  /// In ar, this message translates to:
  /// **'أخذ الطلب كابتن آخر. هذا لا يؤثر عليك.'**
  String get offerTaken;

  /// No description provided for @offerExpired.
  ///
  /// In ar, this message translates to:
  /// **'انتهى وقت الطلب. هذا لا يؤثر عليك.'**
  String get offerExpired;

  /// No description provided for @offerCancelled.
  ///
  /// In ar, this message translates to:
  /// **'ألغى الزبون الطلب. هذا لا يؤثر عليك.'**
  String get offerCancelled;

  /// No description provided for @newOrder.
  ///
  /// In ar, this message translates to:
  /// **'طلب جديد'**
  String get newOrder;

  /// No description provided for @orderToAleppo.
  ///
  /// In ar, this message translates to:
  /// **'طلب إلى حلب'**
  String get orderToAleppo;

  /// No description provided for @orderFromAleppo.
  ///
  /// In ar, this message translates to:
  /// **'طلب من حلب'**
  String get orderFromAleppo;

  /// No description provided for @inCashShort.
  ///
  /// In ar, this message translates to:
  /// **'{currency} نقدًا'**
  String inCashShort(String currency);

  /// No description provided for @secondsLeft.
  ///
  /// In ar, this message translates to:
  /// **'{count, plural, =0{انتهى الوقت} =1{بقيت ثانية واحدة} =2{بقيت ثانيتان} few{بقيت {count} ثوانٍ} many{بقيت {count} ثانية} other{بقيت {count} ثانية}}'**
  String secondsLeft(int count);

  /// No description provided for @awayAndLong.
  ///
  /// In ar, this message translates to:
  /// **'يبعد عنك {far}، {minutes}'**
  String awayAndLong(String far, String minutes);

  /// No description provided for @rideFar.
  ///
  /// In ar, this message translates to:
  /// **'رحلة {far}، {minutes}'**
  String rideFar(String far, String minutes);

  /// No description provided for @ridesWithUs.
  ///
  /// In ar, this message translates to:
  /// **'{count, plural, =0{أول رحلة معنا} =1{رحلة واحدة معنا} =2{رحلتان معنا} few{{count} رحلات معنا} many{{count} رحلة معنا} other{{count} رحلة معنا}}'**
  String ridesWithUs(int count);

  /// No description provided for @noteOfCustomer.
  ///
  /// In ar, this message translates to:
  /// **'ملاحظة الزبون: {note}'**
  String noteOfCustomer(String note);

  /// No description provided for @acceptRide.
  ///
  /// In ar, this message translates to:
  /// **'أقبل الرحلة'**
  String get acceptRide;

  /// No description provided for @checkingFirst.
  ///
  /// In ar, this message translates to:
  /// **'نتأكد أنك الأول'**
  String get checkingFirst;

  /// No description provided for @noThanks.
  ///
  /// In ar, this message translates to:
  /// **'لا، شكرًا'**
  String get noThanks;

  /// No description provided for @refusingIsFree.
  ///
  /// In ar, this message translates to:
  /// **'الرفض لا يؤثر عليك أبدًا.'**
  String get refusingIsFree;

  /// No description provided for @acceptDidNotArrive.
  ///
  /// In ar, this message translates to:
  /// **'لم يصل قبولك. اضغط مرة أخرى قبل أن ينتهي الوقت.'**
  String get acceptDidNotArrive;

  /// No description provided for @someoneFirst.
  ///
  /// In ar, this message translates to:
  /// **'سبقك كابتن آخر'**
  String get someoneFirst;

  /// No description provided for @someoneFirstWhat.
  ///
  /// In ar, this message translates to:
  /// **'هذا لا يؤثر عليك. نعيدك إلى الانتظار تلقائيًا.'**
  String get someoneFirstWhat;

  /// No description provided for @newOrderFor.
  ///
  /// In ar, this message translates to:
  /// **'{order}، {amount} نقدًا'**
  String newOrderFor(String order, String amount);

  /// No description provided for @orderFrom.
  ///
  /// In ar, this message translates to:
  /// **'من {place}، يبعد {far}'**
  String orderFrom(String place, String far);

  /// No description provided for @pressToSee.
  ///
  /// In ar, this message translates to:
  /// **'اضغط لترى الطلب'**
  String get pressToSee;

  /// No description provided for @arriveAt.
  ///
  /// In ar, this message translates to:
  /// **'تصل {time}'**
  String arriveAt(String time);

  /// No description provided for @nameWaitsAt.
  ///
  /// In ar, this message translates to:
  /// **'ينتظرك عند {place}'**
  String nameWaitsAt(String place);

  /// No description provided for @nameWaitsShort.
  ///
  /// In ar, this message translates to:
  /// **'{name} ينتظرك'**
  String nameWaitsShort(String name);

  /// No description provided for @nameWaitsMinutes.
  ///
  /// In ar, this message translates to:
  /// **'{name} ينتظرك، {minutes}'**
  String nameWaitsMinutes(String name, String minutes);

  /// No description provided for @meetsAt.
  ///
  /// In ar, this message translates to:
  /// **'عند {place}'**
  String meetsAt(String place);

  /// No description provided for @iArrived.
  ///
  /// In ar, this message translates to:
  /// **'وصلت'**
  String get iArrived;

  /// No description provided for @comeCloser.
  ///
  /// In ar, this message translates to:
  /// **'اقترب من المكان أولًا'**
  String get comeCloser;

  /// No description provided for @cannotReach.
  ///
  /// In ar, this message translates to:
  /// **'لا أستطيع الوصول'**
  String get cannotReach;

  /// No description provided for @cannotReachQuestion.
  ///
  /// In ar, this message translates to:
  /// **'لماذا لا تستطيع الوصول؟'**
  String get cannotReachQuestion;

  /// No description provided for @withdrawOffline.
  ///
  /// In ar, this message translates to:
  /// **'لا يصل اعتذارك الآن، و{name} ما زال ينتظرك.'**
  String withdrawOffline(String name);

  /// No description provided for @withdrawOfflineCall.
  ///
  /// In ar, this message translates to:
  /// **'لا يصل اعتذارك الآن، و{name} ما زال ينتظرك. إن استطعت فاتصل بنا.'**
  String withdrawOfflineCall(String name);

  /// No description provided for @goOnDriving.
  ///
  /// In ar, this message translates to:
  /// **'أكمل الطريق'**
  String get goOnDriving;

  /// No description provided for @showWholeWay.
  ///
  /// In ar, this message translates to:
  /// **'أظهر الطريق كله'**
  String get showWholeWay;

  /// No description provided for @followMyCar.
  ///
  /// In ar, this message translates to:
  /// **'اتبع سيارتي'**
  String get followMyCar;

  /// No description provided for @askForCode.
  ///
  /// In ar, this message translates to:
  /// **'اطلب الرمز من {name}'**
  String askForCode(String name);

  /// No description provided for @notBeforeHeSits.
  ///
  /// In ar, this message translates to:
  /// **'لا تبدأ حتى يركب.'**
  String get notBeforeHeSits;

  /// No description provided for @waitingSince.
  ///
  /// In ar, this message translates to:
  /// **'تنتظره منذ {time}'**
  String waitingSince(String time);

  /// No description provided for @startCodeDigits.
  ///
  /// In ar, this message translates to:
  /// **'رمز البدء، كتبت {count} من 4'**
  String startCodeDigits(int count);

  /// No description provided for @notThisCode.
  ///
  /// In ar, this message translates to:
  /// **'ليس هذا الرمز. تأكد أنه {name}. {count, plural, =1{بقيت محاولة واحدة} =2{بقيت محاولتان} few{بقيت {count} محاولات} many{بقيت {count} محاولة} other{بقيت {count} محاولة}}.'**
  String notThisCode(String name, int count);

  /// No description provided for @startCodeDead.
  ///
  /// In ar, this message translates to:
  /// **'توقف الرمز بعد 5 محاولات. يظهر الآن رمز جديد عند الزبون.'**
  String get startCodeDead;

  /// No description provided for @typeAndGo.
  ///
  /// In ar, this message translates to:
  /// **'اكتب الرمز وانطلق. نتأكد منه حين يعود الإنترنت.'**
  String get typeAndGo;

  /// No description provided for @leftToWait.
  ///
  /// In ar, this message translates to:
  /// **'بقي {time}'**
  String leftToWait(String time);

  /// No description provided for @nobodyCameGo.
  ///
  /// In ar, this message translates to:
  /// **'لم يأتِ، أذهب'**
  String get nobodyCameGo;

  /// No description provided for @iWait.
  ///
  /// In ar, this message translates to:
  /// **'أنتظر'**
  String get iWait;

  /// No description provided for @rideTo.
  ///
  /// In ar, this message translates to:
  /// **'الرحلة إلى {place}'**
  String rideTo(String place);

  /// No description provided for @withAndPrice.
  ///
  /// In ar, this message translates to:
  /// **'مع {name}، {amount} نقدًا'**
  String withAndPrice(String name, String amount);

  /// No description provided for @codeWasWrong.
  ///
  /// In ar, this message translates to:
  /// **'الرمز الذي كتبته غير صحيح. قف في مكان آمن. سألنا {name} إن كان معك.'**
  String codeWasWrong(String name);

  /// No description provided for @codeCheckedLater.
  ///
  /// In ar, this message translates to:
  /// **'نتأكد من الرمز حين يعود الإنترنت. أكمل الرحلة.'**
  String get codeCheckedLater;

  /// No description provided for @nameChangedDestination.
  ///
  /// In ar, this message translates to:
  /// **'غيّر {name} الوجهة'**
  String nameChangedDestination(String name);

  /// No description provided for @newPrice.
  ///
  /// In ar, this message translates to:
  /// **'السعر الجديد {amount}'**
  String newPrice(String amount);

  /// No description provided for @weArrived.
  ///
  /// In ar, this message translates to:
  /// **'وصلنا'**
  String get weArrived;

  /// No description provided for @endsAtArrival.
  ///
  /// In ar, this message translates to:
  /// **'اقترب من الوجهة أولًا'**
  String get endsAtArrival;

  /// No description provided for @stoppedEarly.
  ///
  /// In ar, this message translates to:
  /// **'توقفنا قبل الوجهة'**
  String get stoppedEarly;

  /// No description provided for @whyStopped.
  ///
  /// In ar, this message translates to:
  /// **'لماذا توقفتم؟'**
  String get whyStopped;

  /// No description provided for @wantsOut.
  ///
  /// In ar, this message translates to:
  /// **'الزبون يريد النزول هنا'**
  String get wantsOut;

  /// No description provided for @wantsOutWhat.
  ///
  /// In ar, this message translates to:
  /// **'يدفع سعر الطريق المقطوع، ونسأله إن كان هذا صحيحًا'**
  String get wantsOutWhat;

  /// No description provided for @carBrokeHere.
  ///
  /// In ar, this message translates to:
  /// **'تعطلت السيارة أو لا أستطيع الإكمال'**
  String get carBrokeHere;

  /// No description provided for @carBrokeHereWhat.
  ///
  /// In ar, this message translates to:
  /// **'لا يدفع الزبون شيئًا'**
  String get carBrokeHereWhat;

  /// No description provided for @customerSeesWhy.
  ///
  /// In ar, this message translates to:
  /// **'يرى الزبون السبب الذي تختاره.'**
  String get customerSeesWhy;

  /// No description provided for @goOnRiding.
  ///
  /// In ar, this message translates to:
  /// **'أكمل الرحلة'**
  String get goOnRiding;

  /// No description provided for @receiveFrom.
  ///
  /// In ar, this message translates to:
  /// **'استلم من {name}'**
  String receiveFrom(String name);

  /// No description provided for @poundsCash.
  ///
  /// In ar, this message translates to:
  /// **'ليرة سورية، نقدًا'**
  String get poundsCash;

  /// No description provided for @notThereYet.
  ///
  /// In ar, this message translates to:
  /// **'لم نصل بعد، أعد الطريق'**
  String get notThereYet;

  /// No description provided for @gotOutEarly.
  ///
  /// In ar, this message translates to:
  /// **'نزل الزبون قبل الوجهة. هذا سعر الطريق المقطوع.'**
  String get gotOutEarly;

  /// No description provided for @keptOnPhone.
  ///
  /// In ar, this message translates to:
  /// **'نحفظها على هاتفك ونرسلها تلقائيًا.'**
  String get keptOnPhone;

  /// No description provided for @iReceived.
  ///
  /// In ar, this message translates to:
  /// **'استلمت {amount}'**
  String iReceived(String amount);

  /// No description provided for @iReceivedOther.
  ///
  /// In ar, this message translates to:
  /// **'استلمت مبلغًا آخر'**
  String get iReceivedOther;

  /// No description provided for @howMuch.
  ///
  /// In ar, this message translates to:
  /// **'كم استلمت؟'**
  String get howMuch;

  /// No description provided for @farAbovePrice.
  ///
  /// In ar, this message translates to:
  /// **'هذا أكثر بكثير من السعر {amount}. هل كتبته صحيحًا؟'**
  String farAbovePrice(String amount);

  /// No description provided for @lockedPriceIs.
  ///
  /// In ar, this message translates to:
  /// **'السعر المقفل {amount}'**
  String lockedPriceIs(String amount);

  /// No description provided for @belowPrice.
  ///
  /// In ar, this message translates to:
  /// **'أقل من السعر بـ {amount}'**
  String belowPrice(String amount);

  /// No description provided for @abovePrice.
  ///
  /// In ar, this message translates to:
  /// **'أكثر من السعر بـ {amount}'**
  String abovePrice(String amount);

  /// No description provided for @samePrice.
  ///
  /// In ar, this message translates to:
  /// **'يساوي السعر المقفل'**
  String get samePrice;

  /// No description provided for @customerSeesAmount.
  ///
  /// In ar, this message translates to:
  /// **'يرى الزبون المبلغ على وصله كما تكتبه.'**
  String get customerSeesAmount;

  /// No description provided for @recordAmount.
  ///
  /// In ar, this message translates to:
  /// **'سجّل {amount}'**
  String recordAmount(String amount);

  /// No description provided for @amountFirst.
  ///
  /// In ar, this message translates to:
  /// **'اكتب المبلغ أولًا'**
  String get amountFirst;

  /// No description provided for @amountTyped.
  ///
  /// In ar, this message translates to:
  /// **'المبلغ {amount}'**
  String amountTyped(String amount);

  /// No description provided for @rideDone.
  ///
  /// In ar, this message translates to:
  /// **'اكتملت الرحلة'**
  String get rideDone;

  /// No description provided for @received.
  ///
  /// In ar, this message translates to:
  /// **'استلمت'**
  String get received;

  /// No description provided for @goOnWorking.
  ///
  /// In ar, this message translates to:
  /// **'أكمل العمل'**
  String get goOnWorking;

  /// No description provided for @nameCancelled.
  ///
  /// In ar, this message translates to:
  /// **'ألغى {name} الرحلة'**
  String nameCancelled(String name);

  /// No description provided for @nameCancelledWhat.
  ///
  /// In ar, this message translates to:
  /// **'لا تكمل الطريق إليه. هذا لا يؤثر عليك.'**
  String get nameCancelledWhat;

  /// No description provided for @nameCancelledBefore.
  ///
  /// In ar, this message translates to:
  /// **'كان الإلغاء قبل أن يصلنا ما سجّلته بلا إنترنت. وصلنا الآن كل شيء، والمبلغ أيضًا، ونراجعه. هذا لا يؤثر عليك.'**
  String get nameCancelledBefore;

  /// No description provided for @codeWrongAtEnd.
  ///
  /// In ar, this message translates to:
  /// **'الرمز الذي كتبته غير صحيح. سألنا {name} إن كان معك.'**
  String codeWrongAtEnd(String name);

  /// No description provided for @saidNotInCar.
  ///
  /// In ar, this message translates to:
  /// **'قال {name} إنه لم يكن في سيارتك. نراجع ما حدث.'**
  String saidNotInCar(String name);

  /// No description provided for @weStoppedRide.
  ///
  /// In ar, this message translates to:
  /// **'أوقفنا هذه الرحلة'**
  String get weStoppedRide;

  /// No description provided for @weStoppedRideWhat.
  ///
  /// In ar, this message translates to:
  /// **'قال {name} إنه ليس في سيارتك. إن كان معك أحد فأنزله في مكان آمن. نراجع ما حدث.'**
  String weStoppedRideWhat(String name);

  /// No description provided for @weStoppedRideCall.
  ///
  /// In ar, this message translates to:
  /// **'قال {name} إنه ليس في سيارتك. إن كان معك أحد فأنزله في مكان آمن. نراجع ما حدث ونتصل بك.'**
  String weStoppedRideCall(String name);

  /// No description provided for @rideOver.
  ///
  /// In ar, this message translates to:
  /// **'انتهت الرحلة'**
  String get rideOver;

  /// No description provided for @rideOverNoShow.
  ///
  /// In ar, this message translates to:
  /// **'انتظرت {minutes} ولم يأتِ {name}. سجّلنا أنك كنت هناك، ولا يؤثر هذا عليك.'**
  String rideOverNoShow(String minutes, String name);

  /// No description provided for @rideOverWhat.
  ///
  /// In ar, this message translates to:
  /// **'انتهت من دونك. هذا لا يؤثر عليك.'**
  String get rideOverWhat;

  /// No description provided for @staySafe.
  ///
  /// In ar, this message translates to:
  /// **'سلامتك'**
  String get staySafe;

  /// No description provided for @staySafeWhat.
  ///
  /// In ar, this message translates to:
  /// **'أخبرنا {name} أن السيارة تعطلت. لا يدفع شيئًا، ونطلب له سيارة أخرى إن أراد.'**
  String staySafeWhat(String name);

  /// No description provided for @staySafeOffline.
  ///
  /// In ar, this message translates to:
  /// **'نخبر {name} حين يعود الإنترنت أن السيارة تعطلت. لا يدفع شيئًا.'**
  String staySafeOffline(String name);

  /// No description provided for @stopUntilFixed.
  ///
  /// In ar, this message translates to:
  /// **'أوقف العمل حتى أصلحها'**
  String get stopUntilFixed;

  /// No description provided for @carIsReady.
  ///
  /// In ar, this message translates to:
  /// **'السيارة جاهزة، أكمل العمل'**
  String get carIsReady;

  /// No description provided for @stillHere.
  ///
  /// In ar, this message translates to:
  /// **'هل ما زلت هنا؟'**
  String get stillHere;

  /// No description provided for @stillHereWhat.
  ///
  /// In ar, this message translates to:
  /// **'فاتتك طلبات متتالية. لا يؤثر هذا عليك، لكن الزبون ينتظر.'**
  String get stillHereWhat;

  /// No description provided for @yesHere.
  ///
  /// In ar, this message translates to:
  /// **'نعم، أنا هنا'**
  String get yesHere;

  /// No description provided for @stillHereEnds.
  ///
  /// In ar, this message translates to:
  /// **'إن لم تجب خلال {time}، نوقف العمل بدلًا عنك.'**
  String stillHereEnds(String time);

  /// No description provided for @noRidesCaptain.
  ///
  /// In ar, this message translates to:
  /// **'كل رحلة تكملها تجدها هنا مع ما استلمته.'**
  String get noRidesCaptain;

  /// No description provided for @ridesKeptHere.
  ///
  /// In ar, this message translates to:
  /// **'هذه رحلاتك المحفوظة على هاتفك.'**
  String get ridesKeptHere;

  /// No description provided for @countOfRides.
  ///
  /// In ar, this message translates to:
  /// **'{count, plural, =0{لا رحلات} =1{رحلة واحدة} =2{رحلتان} few{{count} رحلات} many{{count} رحلة} other{{count} رحلة}}'**
  String countOfRides(int count);

  /// No description provided for @ridesAndSum.
  ///
  /// In ar, this message translates to:
  /// **'{rides}، {amount}'**
  String ridesAndSum(String rides, String amount);

  /// No description provided for @timeAndName.
  ///
  /// In ar, this message translates to:
  /// **'{time}، {name}'**
  String timeAndName(String time, String name);

  /// No description provided for @timeAndCancelled.
  ///
  /// In ar, this message translates to:
  /// **'{time}، ألغاها الزبون'**
  String timeAndCancelled(String time);

  /// No description provided for @timeAndNoShow.
  ///
  /// In ar, this message translates to:
  /// **'{time}، لم يأتِ الزبون'**
  String timeAndNoShow(String time);

  /// No description provided for @timeAndBroken.
  ///
  /// In ar, this message translates to:
  /// **'{time}، توقفت السيارة'**
  String timeAndBroken(String time);

  /// No description provided for @timeAndEnded.
  ///
  /// In ar, this message translates to:
  /// **'{time}، لم تكتمل'**
  String timeAndEnded(String time);

  /// No description provided for @theCustomer.
  ///
  /// In ar, this message translates to:
  /// **'الزبون'**
  String get theCustomer;

  /// No description provided for @cancelledByCustomer.
  ///
  /// In ar, this message translates to:
  /// **'ألغى الزبون هذه الرحلة. لا يؤثر هذا عليك.'**
  String get cancelledByCustomer;

  /// No description provided for @endedNoShow.
  ///
  /// In ar, this message translates to:
  /// **'لم يأتِ الزبون. لا يؤثر هذا عليك.'**
  String get endedNoShow;

  /// No description provided for @endedBroken.
  ///
  /// In ar, this message translates to:
  /// **'تعطلت السيارة، ولم يدفع الزبون شيئًا.'**
  String get endedBroken;

  /// No description provided for @endedOther.
  ///
  /// In ar, this message translates to:
  /// **'لم تكتمل هذه الرحلة.'**
  String get endedOther;

  /// No description provided for @noOrdersCome.
  ///
  /// In ar, this message translates to:
  /// **'لا تصلني طلبات'**
  String get noOrdersCome;

  /// No description provided for @noOrdersComeWhat.
  ///
  /// In ar, this message translates to:
  /// **'نفحص هاتفك خطوة خطوة'**
  String get noOrdersComeWhat;

  /// No description provided for @questionsOfCaptains.
  ///
  /// In ar, this message translates to:
  /// **'أسئلة الكباتن'**
  String get questionsOfCaptains;

  /// No description provided for @askRefuse.
  ///
  /// In ar, this message translates to:
  /// **'هل يضرني رفض طلب؟'**
  String get askRefuse;

  /// No description provided for @askRefuseAnswer.
  ///
  /// In ar, this message translates to:
  /// **'لا. الرفض وانتهاء الوقت لا ينقصان شيئًا ولا يؤخران طلبك التالي.'**
  String get askRefuseAnswer;

  /// No description provided for @askThree.
  ///
  /// In ar, this message translates to:
  /// **'لماذا تصل الطلبات إلى أكثر من كابتن؟'**
  String get askThree;

  /// No description provided for @askThreeAnswer.
  ///
  /// In ar, this message translates to:
  /// **'نسأل الأقرب إلى الزبون في الوقت نفسه، وأول من يقبل يأخذ الرحلة. هكذا لا ينتظر الزبون.'**
  String get askThreeAnswer;

  /// No description provided for @askOffline.
  ///
  /// In ar, this message translates to:
  /// **'ماذا لو انقطع الإنترنت؟'**
  String get askOffline;

  /// No description provided for @askOfflineAnswer.
  ///
  /// In ar, this message translates to:
  /// **'أكمل رحلتك. الطريق محفوظ على هاتفك، والرمز والمبلغ يصلان إلينا حين يعود.'**
  String get askOfflineAnswer;

  /// No description provided for @askTraffic.
  ///
  /// In ar, this message translates to:
  /// **'ماذا لو طال الطريق بسبب الزحام؟'**
  String get askTraffic;

  /// No description provided for @askTrafficAnswer.
  ///
  /// In ar, this message translates to:
  /// **'السعر مقفل للطرفين. يتغيّر فقط إن غيّر الزبون وجهته، وترى السعر الجديد فورًا.'**
  String get askTrafficAnswer;

  /// No description provided for @askUnpaid.
  ///
  /// In ar, this message translates to:
  /// **'ماذا لو لم يدفع الزبون؟'**
  String get askUnpaid;

  /// No description provided for @askUnpaidAnswer.
  ///
  /// In ar, this message translates to:
  /// **'اكتب المبلغ الذي استلمته فعلًا، ولو كان صفرًا، ثم اضغط «أخبر نوينا». نسأل الزبون، وإن صحّ ذلك نعيد لك عمولة الرحلة.'**
  String get askUnpaidAnswer;

  /// No description provided for @myCar.
  ///
  /// In ar, this message translates to:
  /// **'سيارتي'**
  String get myCar;

  /// No description provided for @isPhoneReadyForWork.
  ///
  /// In ar, this message translates to:
  /// **'هاتفي جاهز للعمل؟'**
  String get isPhoneReadyForWork;

  /// No description provided for @allReady.
  ///
  /// In ar, this message translates to:
  /// **'كل شيء جاهز'**
  String get allReady;

  /// No description provided for @couldBeBetter.
  ///
  /// In ar, this message translates to:
  /// **'يوجد ما يمكن تحسينه'**
  String get couldBeBetter;

  /// No description provided for @nightLookWhy.
  ///
  /// In ar, this message translates to:
  /// **'أريح لعينيك في القيادة ليلًا'**
  String get nightLookWhy;

  /// No description provided for @loudRing.
  ///
  /// In ar, this message translates to:
  /// **'رنين الطلب العالي'**
  String get loudRing;

  /// No description provided for @loudRingWhy.
  ///
  /// In ar, this message translates to:
  /// **'بدونه يهتز الهاتف فقط'**
  String get loudRingWhy;

  /// No description provided for @carModel.
  ///
  /// In ar, this message translates to:
  /// **'النوع'**
  String get carModel;

  /// No description provided for @carColour.
  ///
  /// In ar, this message translates to:
  /// **'اللون'**
  String get carColour;

  /// No description provided for @worksAs.
  ///
  /// In ar, this message translates to:
  /// **'تعمل كـ'**
  String get worksAs;

  /// No description provided for @carReviewed.
  ///
  /// In ar, this message translates to:
  /// **'يتأكد الزبون من اللوحة قبل أن يركب، لذلك نراجع أي تغيير أولًا.'**
  String get carReviewed;

  /// No description provided for @loadingCar.
  ///
  /// In ar, this message translates to:
  /// **'نفتح بيانات سيارتك'**
  String get loadingCar;

  /// No description provided for @carOffline.
  ///
  /// In ar, this message translates to:
  /// **'تظهر سيارتك هنا حين يعود الإنترنت.'**
  String get carOffline;

  /// No description provided for @netStripRide.
  ///
  /// In ar, this message translates to:
  /// **'أكمل رحلتك كالعادة.'**
  String get netStripRide;

  /// No description provided for @wentBack.
  ///
  /// In ar, this message translates to:
  /// **'لم تُسجَّل هذه الخطوة. تابع من هنا.'**
  String get wentBack;

  /// No description provided for @retriesAlone.
  ///
  /// In ar, this message translates to:
  /// **'نعيد المحاولة وحدنا.'**
  String get retriesAlone;

  /// No description provided for @locationOffOnRide.
  ///
  /// In ar, this message translates to:
  /// **'الموقع مغلق. شغّله ليعرف الزبون أين أنت.'**
  String get locationOffOnRide;

  /// No description provided for @turnRight.
  ///
  /// In ar, this message translates to:
  /// **'يمينًا'**
  String get turnRight;

  /// No description provided for @turnLeft.
  ///
  /// In ar, this message translates to:
  /// **'يسارًا'**
  String get turnLeft;

  /// No description provided for @turnSlightRight.
  ///
  /// In ar, this message translates to:
  /// **'يمينًا قليلًا'**
  String get turnSlightRight;

  /// No description provided for @turnSlightLeft.
  ///
  /// In ar, this message translates to:
  /// **'يسارًا قليلًا'**
  String get turnSlightLeft;

  /// No description provided for @forkRight.
  ///
  /// In ar, this message translates to:
  /// **'يمينًا عند المفترق'**
  String get forkRight;

  /// No description provided for @forkLeft.
  ///
  /// In ar, this message translates to:
  /// **'يسارًا عند المفترق'**
  String get forkLeft;

  /// No description provided for @uTurn.
  ///
  /// In ar, this message translates to:
  /// **'استدر للخلف'**
  String get uTurn;

  /// No description provided for @roundabout.
  ///
  /// In ar, this message translates to:
  /// **'عند الدوار'**
  String get roundabout;

  /// No description provided for @roundaboutExit.
  ///
  /// In ar, this message translates to:
  /// **'{exit, select, 1{عند الدوار، المخرج الأول} 2{عند الدوار، المخرج الثاني} 3{عند الدوار، المخرج الثالث} 4{عند الدوار، المخرج الرابع} 5{عند الدوار، المخرج الخامس} 6{عند الدوار، المخرج السادس} other{عند الدوار، المخرج {exit}}}'**
  String roundaboutExit(String exit);

  /// No description provided for @turnNear.
  ///
  /// In ar, this message translates to:
  /// **'{turn}، قرب {place}'**
  String turnNear(String turn, String place);

  /// No description provided for @thenTurn.
  ///
  /// In ar, this message translates to:
  /// **'ثم {turn}'**
  String thenTurn(String turn);

  /// No description provided for @turnNow.
  ///
  /// In ar, this message translates to:
  /// **'الآن'**
  String get turnNow;

  /// No description provided for @inFrontOfYou.
  ///
  /// In ar, this message translates to:
  /// **'أمامك'**
  String get inFrontOfYou;

  /// No description provided for @onYourRight.
  ///
  /// In ar, this message translates to:
  /// **'على يمينك'**
  String get onYourRight;

  /// No description provided for @onYourLeft.
  ///
  /// In ar, this message translates to:
  /// **'على يسارك'**
  String get onYourLeft;

  /// No description provided for @personAt.
  ///
  /// In ar, this message translates to:
  /// **'{name} عند {place}'**
  String personAt(String name, String place);

  /// No description provided for @followTheLine.
  ///
  /// In ar, this message translates to:
  /// **'اتبع الخط على الخريطة'**
  String get followTheLine;

  /// No description provided for @keepGoing.
  ///
  /// In ar, this message translates to:
  /// **'أكمل الطريق'**
  String get keepGoing;

  /// No description provided for @weakPlace.
  ///
  /// In ar, this message translates to:
  /// **'إشارة الموقع ضعيفة'**
  String get weakPlace;

  /// No description provided for @newWay.
  ///
  /// In ar, this message translates to:
  /// **'طريق جديد'**
  String get newWay;

  /// No description provided for @newWayFromHere.
  ///
  /// In ar, this message translates to:
  /// **'عدّلناه من مكانك'**
  String get newWayFromHere;

  /// No description provided for @newWayLookedFor.
  ///
  /// In ar, this message translates to:
  /// **'نبحث عنه من مكانك'**
  String get newWayLookedFor;

  /// No description provided for @backToSavedWay.
  ///
  /// In ar, this message translates to:
  /// **'ارجع إلى الطريق المحفوظ'**
  String get backToSavedWay;

  /// No description provided for @wayVoice.
  ///
  /// In ar, this message translates to:
  /// **'صوت الطريق'**
  String get wayVoice;

  /// No description provided for @voiceAll.
  ///
  /// In ar, this message translates to:
  /// **'كل التعليمات'**
  String get voiceAll;

  /// No description provided for @voiceAllWhat.
  ///
  /// In ar, this message translates to:
  /// **'قبل المنعطف بمسافة، ثم عنده'**
  String get voiceAllWhat;

  /// No description provided for @voiceAtTurn.
  ///
  /// In ar, this message translates to:
  /// **'عند المنعطف فقط'**
  String get voiceAtTurn;

  /// No description provided for @voiceAtTurnWhat.
  ///
  /// In ar, this message translates to:
  /// **'لمن يعرف المدينة'**
  String get voiceAtTurnWhat;

  /// No description provided for @voiceNone.
  ///
  /// In ar, this message translates to:
  /// **'بلا صوت'**
  String get voiceNone;

  /// No description provided for @voiceNoneWhat.
  ///
  /// In ar, this message translates to:
  /// **'تبقى الإشارات على الشاشة'**
  String get voiceNoneWhat;

  /// No description provided for @voiceHow.
  ///
  /// In ar, this message translates to:
  /// **'يعمل بلا إنترنت، ويخفض صوت الأغاني والمذياع حين يتكلم، ويسكت أثناء المكالمة.'**
  String get voiceHow;

  /// No description provided for @voiceTry.
  ///
  /// In ar, this message translates to:
  /// **'جرّب الصوت'**
  String get voiceTry;

  /// No description provided for @voiceTurnOn.
  ///
  /// In ar, this message translates to:
  /// **'شغّل صوت الطريق'**
  String get voiceTurnOn;

  /// No description provided for @voiceTurnOff.
  ///
  /// In ar, this message translates to:
  /// **'أسكت صوت الطريق'**
  String get voiceTurnOff;

  /// No description provided for @endsIn.
  ///
  /// In ar, this message translates to:
  /// **'تنتهي {days, plural, =0{اليوم} =1{غدًا} =2{بعد يومين} few{بعد {days} أيام} many{بعد {days} يومًا} other{بعد {days} يوم}}'**
  String endsIn(int days);

  /// No description provided for @endedBefore.
  ///
  /// In ar, this message translates to:
  /// **'انتهت {days, plural, =1{أمس} =2{قبل يومين} few{قبل {days} أيام} many{قبل {days} يومًا} other{قبل {days} يوم}}'**
  String endedBefore(int days);

  /// No description provided for @endsOn.
  ///
  /// In ar, this message translates to:
  /// **'تنتهي في {date}'**
  String endsOn(String date);

  /// No description provided for @paperWarns.
  ///
  /// In ar, this message translates to:
  /// **'{paper}: {when}.'**
  String paperWarns(String paper, String when);

  /// No description provided for @paperEnded.
  ///
  /// In ar, this message translates to:
  /// **'{paper}: {when}. قد نوقف حسابك حتى تصل الجديدة.'**
  String paperEnded(String paper, String when);

  /// No description provided for @newerArrived.
  ///
  /// In ar, this message translates to:
  /// **'وصلت الجديدة: {paper}. نراجعها.'**
  String newerArrived(String paper);

  /// No description provided for @newerSending.
  ///
  /// In ar, this message translates to:
  /// **'{paper}: نرسل الجديدة.'**
  String newerSending(String paper);

  /// No description provided for @newerWaits.
  ///
  /// In ar, this message translates to:
  /// **'{paper}: الجديدة محفوظة على هاتفك. نرسلها حين يعود الإنترنت.'**
  String newerWaits(String paper);

  /// No description provided for @newerFailed.
  ///
  /// In ar, this message translates to:
  /// **'{paper}: لم تصل الجديدة. هي محفوظة على هاتفك.'**
  String newerFailed(String paper);

  /// No description provided for @newerSentBack.
  ///
  /// In ar, this message translates to:
  /// **'{paper}: نحتاج صورة أخرى. {why}'**
  String newerSentBack(String paper, String why);

  /// No description provided for @photographNewer.
  ///
  /// In ar, this message translates to:
  /// **'صوّر الجديدة'**
  String get photographNewer;

  /// No description provided for @photographNewerOf.
  ///
  /// In ar, this message translates to:
  /// **'صوّر الجديدة: {paper}'**
  String photographNewerOf(String paper);

  /// No description provided for @newerIsHere.
  ///
  /// In ar, this message translates to:
  /// **'وصلت'**
  String get newerIsHere;

  /// No description provided for @newerIsHereWhat.
  ///
  /// In ar, this message translates to:
  /// **'نراجع {paper} الجديدة، وتجد الجواب هنا.'**
  String newerIsHereWhat(String paper);

  /// No description provided for @fine.
  ///
  /// In ar, this message translates to:
  /// **'تمام'**
  String get fine;

  /// No description provided for @backAtWork.
  ///
  /// In ar, this message translates to:
  /// **'عدت إلى العمل. شكرًا لصبرك.'**
  String get backAtWork;

  /// No description provided for @newCarBusy.
  ///
  /// In ar, this message translates to:
  /// **'سيارتك الجديدة في العمل مع كابتن آخر، فأوقفنا عملك الآن. ابدأ حين يخرج هو.'**
  String get newCarBusy;

  /// No description provided for @suspended.
  ///
  /// In ar, this message translates to:
  /// **'حسابك موقوف'**
  String get suspended;

  /// No description provided for @suspendedWhat.
  ///
  /// In ar, this message translates to:
  /// **'لا تصلك طلبات الآن. رحلاتك وحسابك مفتوحة لك.'**
  String get suspendedWhat;

  /// No description provided for @reasonSince.
  ///
  /// In ar, this message translates to:
  /// **'السبب، {when}. {why}'**
  String reasonSince(String when, String why);

  /// No description provided for @youWrote.
  ///
  /// In ar, this message translates to:
  /// **'كتبت لنا'**
  String get youWrote;

  /// No description provided for @withPicture.
  ///
  /// In ar, this message translates to:
  /// **'معه صورة'**
  String get withPicture;

  /// No description provided for @answeredBefore.
  ///
  /// In ar, this message translates to:
  /// **'يجيبك شخص من الفريق قبل {date}، {time}.'**
  String answeredBefore(String date, String time);

  /// No description provided for @answerIsLate.
  ///
  /// In ar, this message translates to:
  /// **'تأخرنا عليك، ونعتذر. وصل اعتراضك إلى مدير نوينا نفسه، وهو من يجيبك.'**
  String get answerIsLate;

  /// No description provided for @ourAnswer.
  ///
  /// In ar, this message translates to:
  /// **'جوابنا على اعتراضك'**
  String get ourAnswer;

  /// No description provided for @newerThenBack.
  ///
  /// In ar, this message translates to:
  /// **'وصلت الجديدة من {paper}. نراجعها ثم نعيدك إلى العمل.'**
  String newerThenBack(String paper);

  /// No description provided for @newerIsGood.
  ///
  /// In ar, this message translates to:
  /// **'قبلنا الجديدة: {paper}. بقي أن يقرر الفريق عودتك إلى العمل.'**
  String newerIsGood(String paper);

  /// No description provided for @needAnotherBecause.
  ///
  /// In ar, this message translates to:
  /// **'نحتاج صورة أخرى: {why}'**
  String needAnotherBecause(String why);

  /// No description provided for @appeal.
  ///
  /// In ar, this message translates to:
  /// **'أعترض'**
  String get appeal;

  /// No description provided for @appealAgain.
  ///
  /// In ar, this message translates to:
  /// **'عندي شيء جديد أقوله'**
  String get appealAgain;

  /// No description provided for @yourAppeal.
  ///
  /// In ar, this message translates to:
  /// **'اعتراضك'**
  String get yourAppeal;

  /// No description provided for @whySuspended.
  ///
  /// In ar, this message translates to:
  /// **'سبب الإيقاف'**
  String get whySuspended;

  /// No description provided for @whatHappened.
  ///
  /// In ar, this message translates to:
  /// **'ماذا حدث من جهتك؟'**
  String get whatHappened;

  /// No description provided for @writeAsYouSpeak.
  ///
  /// In ar, this message translates to:
  /// **'اكتب كما تتكلم'**
  String get writeAsYouSpeak;

  /// No description provided for @whatHappenedFirst.
  ///
  /// In ar, this message translates to:
  /// **'اكتب ما حدث أولًا'**
  String get whatHappenedFirst;

  /// No description provided for @sendAppeal.
  ///
  /// In ar, this message translates to:
  /// **'أرسل الاعتراض'**
  String get sendAppeal;

  /// No description provided for @addPicture.
  ///
  /// In ar, this message translates to:
  /// **'أضف صورة'**
  String get addPicture;

  /// No description provided for @addPictureWhy.
  ///
  /// In ar, this message translates to:
  /// **'إن كان عندك ما يثبت كلامك'**
  String get addPictureWhy;

  /// No description provided for @onePicture.
  ///
  /// In ar, this message translates to:
  /// **'صورة واحدة'**
  String get onePicture;

  /// No description provided for @pressToRemove.
  ///
  /// In ar, this message translates to:
  /// **'اضغط لتزيلها'**
  String get pressToRemove;

  /// No description provided for @clearAdd.
  ///
  /// In ar, this message translates to:
  /// **'واضحة، أضفها'**
  String get clearAdd;

  /// No description provided for @whatShowsIt.
  ///
  /// In ar, this message translates to:
  /// **'ما يثبت كلامك'**
  String get whatShowsIt;

  /// No description provided for @tipProof.
  ///
  /// In ar, this message translates to:
  /// **'محادثة أو ورقة أو مكان، كلها تنفع.'**
  String get tipProof;

  /// No description provided for @officeChanged.
  ///
  /// In ar, this message translates to:
  /// **'تغيّر شيء قبل قليل. هذا حاله الآن.'**
  String get officeChanged;

  /// No description provided for @myPapers.
  ///
  /// In ar, this message translates to:
  /// **'وثائقي'**
  String get myPapers;

  /// No description provided for @myPapersWhat.
  ///
  /// In ar, this message translates to:
  /// **'نذكّرك قبل أن تنتهي وثيقة. ولا تظهر صورها على الهاتف حفاظًا عليك.'**
  String get myPapersWhat;

  /// No description provided for @allValid.
  ///
  /// In ar, this message translates to:
  /// **'كلها سارية'**
  String get allValid;

  /// No description provided for @reviewingNewer.
  ///
  /// In ar, this message translates to:
  /// **'نراجع الجديدة'**
  String get reviewingNewer;

  /// No description provided for @newerReviewed.
  ///
  /// In ar, this message translates to:
  /// **'وصلت الجديدة، ونراجعها'**
  String get newerReviewed;

  /// No description provided for @paperOnPhone.
  ///
  /// In ar, this message translates to:
  /// **'الجديدة محفوظة على هاتفك'**
  String get paperOnPhone;

  /// No description provided for @noPapersHere.
  ///
  /// In ar, this message translates to:
  /// **'ليس عندنا الآن وثيقة لك لها تاريخ انتهاء.'**
  String get noPapersHere;

  /// No description provided for @paperNotThere.
  ///
  /// In ar, this message translates to:
  /// **'ليست عندنا بعد'**
  String get paperNotThere;

  /// No description provided for @paperEndsSoon.
  ///
  /// In ar, this message translates to:
  /// **'{paper}: تنتهي قريبًا'**
  String paperEndsSoon(String paper);

  /// No description provided for @paperHasEnded.
  ///
  /// In ar, this message translates to:
  /// **'{paper}: انتهت'**
  String paperHasEnded(String paper);

  /// No description provided for @paperEndsAt.
  ///
  /// In ar, this message translates to:
  /// **'تنتهي في'**
  String get paperEndsAt;

  /// No description provided for @reviewedBy.
  ///
  /// In ar, this message translates to:
  /// **'راجعها'**
  String get reviewedBy;

  /// No description provided for @teamOfNawaina.
  ///
  /// In ar, this message translates to:
  /// **'فريق نوينا'**
  String get teamOfNawaina;

  /// No description provided for @newerIfYouHave.
  ///
  /// In ar, this message translates to:
  /// **'إن صارت عندك وثيقة أحدث، فأرسل صورتها. تعمل بالقديمة حتى نراجعها.'**
  String get newerIfYouHave;

  /// No description provided for @sendNewer.
  ///
  /// In ar, this message translates to:
  /// **'أرسل الجديدة'**
  String get sendNewer;

  /// No description provided for @aboutMeTitle.
  ///
  /// In ar, this message translates to:
  /// **'بياناتي'**
  String get aboutMeTitle;

  /// No description provided for @wholeName.
  ///
  /// In ar, this message translates to:
  /// **'الاسم'**
  String get wholeName;

  /// No description provided for @signInNumber.
  ///
  /// In ar, this message translates to:
  /// **'رقم الدخول'**
  String get signInNumber;

  /// No description provided for @customerSeesYou.
  ///
  /// In ar, this message translates to:
  /// **'يرى الزبون اسمك الأول وصورتك، فلا يتغيران إلا بعد مراجعتنا.'**
  String get customerSeesYou;

  /// No description provided for @sendNewPortrait.
  ///
  /// In ar, this message translates to:
  /// **'أرسل صورة جديدة'**
  String get sendNewPortrait;

  /// No description provided for @portraitReviewed.
  ///
  /// In ar, this message translates to:
  /// **'نراجع صورتك الجديدة. يرى الزبون القديمة حتى نوافق.'**
  String get portraitReviewed;

  /// No description provided for @portraitOnPhone.
  ///
  /// In ar, this message translates to:
  /// **'صورتك الجديدة محفوظة على هاتفك. نرسلها حين يعود الإنترنت.'**
  String get portraitOnPhone;

  /// No description provided for @portraitSentBack.
  ///
  /// In ar, this message translates to:
  /// **'نحتاج صورة أخرى لك. {why}'**
  String portraitSentBack(String why);

  /// No description provided for @changedMyCar.
  ///
  /// In ar, this message translates to:
  /// **'غيّرت سيارتي'**
  String get changedMyCar;

  /// No description provided for @reviewingNewCar.
  ///
  /// In ar, this message translates to:
  /// **'نراجع سيارتك الجديدة'**
  String get reviewingNewCar;

  /// No description provided for @reviewingNewCarWhat.
  ///
  /// In ar, this message translates to:
  /// **'نراجع سيارتك الجديدة: {model}، لوحة {plate}. تعمل بهذه حتى نوافق ونفحص الجديدة في المكتب.'**
  String reviewingNewCarWhat(String model, String plate);

  /// No description provided for @newCarAfterRide.
  ///
  /// In ar, this message translates to:
  /// **'قبلنا سيارتك الجديدة: {model}، لوحة {plate}. تعمل بها بعد هذه الرحلة.'**
  String newCarAfterRide(String model, String plate);

  /// No description provided for @newCarRefused.
  ///
  /// In ar, this message translates to:
  /// **'لم نقبل السيارة الجديدة. {why}'**
  String newCarRefused(String why);

  /// No description provided for @goOnWithCarPapers.
  ///
  /// In ar, this message translates to:
  /// **'أكمل أوراق السيارة الجديدة'**
  String get goOnWithCarPapers;

  /// No description provided for @newCar.
  ///
  /// In ar, this message translates to:
  /// **'السيارة الجديدة'**
  String get newCar;

  /// No description provided for @newCarWhat.
  ///
  /// In ar, this message translates to:
  /// **'تعمل بسيارتك الحالية حتى نوافق ونفحص الجديدة.'**
  String get newCarWhat;

  /// No description provided for @papersOfNewCar.
  ///
  /// In ar, this message translates to:
  /// **'أوراق السيارة الجديدة'**
  String get papersOfNewCar;

  /// No description provided for @forTheCar.
  ///
  /// In ar, this message translates to:
  /// **'للسيارة {model}، لوحة {plate}.'**
  String forTheCar(String model, String plate);

  /// No description provided for @sendForReview.
  ///
  /// In ar, this message translates to:
  /// **'أرسلها للمراجعة'**
  String get sendForReview;

  /// No description provided for @correctCar.
  ///
  /// In ar, this message translates to:
  /// **'صحّح بيانات السيارة'**
  String get correctCar;

  /// No description provided for @myBalance.
  ///
  /// In ar, this message translates to:
  /// **'رصيدي'**
  String get myBalance;

  /// No description provided for @balanceIs.
  ///
  /// In ar, this message translates to:
  /// **'رصيدك {amount}'**
  String balanceIs(String amount);

  /// No description provided for @everyInAndOut.
  ///
  /// In ar, this message translates to:
  /// **'كل ما دخل وخرج'**
  String get everyInAndOut;

  /// No description provided for @balanceNow.
  ///
  /// In ar, this message translates to:
  /// **'رصيدك الآن'**
  String get balanceNow;

  /// No description provided for @howToTopUp.
  ///
  /// In ar, this message translates to:
  /// **'كيف أشحن؟'**
  String get howToTopUp;

  /// No description provided for @nothingInBalance.
  ///
  /// In ar, this message translates to:
  /// **'لا شيء بعد. أول شحن أو خصم يظهر هنا.'**
  String get nothingInBalance;

  /// No description provided for @olderDays.
  ///
  /// In ar, this message translates to:
  /// **'الأيام السابقة'**
  String get olderDays;

  /// No description provided for @topUpFrom.
  ///
  /// In ar, this message translates to:
  /// **'شحن من {shop}'**
  String topUpFrom(String shop);

  /// No description provided for @commissionOfRide.
  ///
  /// In ar, this message translates to:
  /// **'عمولة رحلة'**
  String get commissionOfRide;

  /// No description provided for @correctionOfBalance.
  ///
  /// In ar, this message translates to:
  /// **'تصحيح'**
  String get correctionOfBalance;

  /// No description provided for @youPaidCash.
  ///
  /// In ar, this message translates to:
  /// **'دفعت نقدًا'**
  String get youPaidCash;

  /// No description provided for @theAmount.
  ///
  /// In ar, this message translates to:
  /// **'المبلغ'**
  String get theAmount;

  /// No description provided for @whoTookIt.
  ///
  /// In ar, this message translates to:
  /// **'استلمها'**
  String get whoTookIt;

  /// No description provided for @youConfirmed.
  ///
  /// In ar, this message translates to:
  /// **'أكّدتها أنت'**
  String get youConfirmed;

  /// No description provided for @balanceAfterIt.
  ///
  /// In ar, this message translates to:
  /// **'رصيدك بعدها'**
  String get balanceAfterIt;

  /// No description provided for @staysYours.
  ///
  /// In ar, this message translates to:
  /// **'يبقى لك {amount}'**
  String staysYours(String amount);

  /// No description provided for @afterCommission.
  ///
  /// In ar, this message translates to:
  /// **'بعد عمولتنا {amount}'**
  String afterCommission(String amount);

  /// No description provided for @allYours.
  ///
  /// In ar, this message translates to:
  /// **'كلها لك.'**
  String get allYours;

  /// No description provided for @freeUntil.
  ///
  /// In ar, this message translates to:
  /// **'مجاني حتى {date}'**
  String freeUntil(String date);

  /// No description provided for @freeNow.
  ///
  /// In ar, this message translates to:
  /// **'مجاني الآن'**
  String get freeNow;

  /// No description provided for @dayIsFull.
  ///
  /// In ar, this message translates to:
  /// **'اكتملت عمولة اليوم'**
  String get dayIsFull;

  /// No description provided for @monthIsFull.
  ///
  /// In ar, this message translates to:
  /// **'اكتملت عمولة الشهر'**
  String get monthIsFull;

  /// No description provided for @ourCommission.
  ///
  /// In ar, this message translates to:
  /// **'عمولتنا'**
  String get ourCommission;

  /// No description provided for @ourCommissionOf.
  ///
  /// In ar, this message translates to:
  /// **'عمولتنا {rate}'**
  String ourCommissionOf(String rate);

  /// No description provided for @nothingBecauseFree.
  ///
  /// In ar, this message translates to:
  /// **'0، لأنها مجانية'**
  String get nothingBecauseFree;

  /// No description provided for @nothingBecauseFull.
  ///
  /// In ar, this message translates to:
  /// **'0، اكتمل الحد'**
  String get nothingBecauseFull;

  /// No description provided for @stayedYours.
  ///
  /// In ar, this message translates to:
  /// **'بقي لك'**
  String get stayedYours;

  /// No description provided for @wouldHaveBeen.
  ///
  /// In ar, this message translates to:
  /// **'كانت العمولة ستكون'**
  String get wouldHaveBeen;

  /// No description provided for @commissionComesLater.
  ///
  /// In ar, this message translates to:
  /// **'عمولتنا ورصيدك يظهران حين يعود الإنترنت.'**
  String get commissionComesLater;

  /// No description provided for @noCommissionHere.
  ///
  /// In ar, this message translates to:
  /// **'لا عمولة على هذه الرحلة'**
  String get noCommissionHere;

  /// No description provided for @noMoreToday.
  ///
  /// In ar, this message translates to:
  /// **'أخذنا منك {amount} اليوم، ولا نأخذ أكثر حتى الغد.'**
  String noMoreToday(String amount);

  /// No description provided for @noMoreThisMonth.
  ///
  /// In ar, this message translates to:
  /// **'أخذنا منك {amount} هذا الشهر، ولا نأخذ أكثر حتى الشهر القادم.'**
  String noMoreThisMonth(String amount);

  /// No description provided for @lastOfDay.
  ///
  /// In ar, this message translates to:
  /// **'بقي {amount} حتى الحد، فأخذناها فقط. رحلاتك حتى الغد كلها لك.'**
  String lastOfDay(String amount);

  /// No description provided for @lastOfMonth.
  ///
  /// In ar, this message translates to:
  /// **'بقي {amount} حتى الحد، فأخذناها فقط. رحلاتك حتى الشهر القادم كلها لك.'**
  String lastOfMonth(String amount);

  /// No description provided for @afterRides.
  ///
  /// In ar, this message translates to:
  /// **'{count, plural, =1{رحلة واحدة} =2{رحلتين} few{{count} رحلات} many{{count} رحلة} other{{count} رحلة}}'**
  String afterRides(int count);

  /// No description provided for @lastsFor.
  ///
  /// In ar, this message translates to:
  /// **'يكفي نحو {rides}'**
  String lastsFor(String rides);

  /// No description provided for @lastsForNone.
  ///
  /// In ar, this message translates to:
  /// **'لا يكفي رحلة كاملة'**
  String get lastsForNone;

  /// No description provided for @lastsTopUpSoon.
  ///
  /// In ar, this message translates to:
  /// **'{lasts}. اشحن قريبًا.'**
  String lastsTopUpSoon(String lasts);

  /// No description provided for @yourBalance.
  ///
  /// In ar, this message translates to:
  /// **'رصيدك {lasts}.'**
  String yourBalance(String lasts);

  /// No description provided for @ordersUntil.
  ///
  /// In ar, this message translates to:
  /// **'تصلك الطلبات حتى {amount}'**
  String ordersUntil(String amount);

  /// No description provided for @belowZeroWarning.
  ///
  /// In ar, this message translates to:
  /// **'رصيدك تحت الصفر. تصلك الطلبات حتى {amount}.'**
  String belowZeroWarning(String amount);

  /// No description provided for @belowZero.
  ///
  /// In ar, this message translates to:
  /// **'تحت الصفر'**
  String get belowZero;

  /// No description provided for @ordersStopped.
  ///
  /// In ar, this message translates to:
  /// **'توقفت الطلبات'**
  String get ordersStopped;

  /// No description provided for @ordersStoppedTopUp.
  ///
  /// In ar, this message translates to:
  /// **'توقفت الطلبات. اشحن لتعود.'**
  String get ordersStoppedTopUp;

  /// No description provided for @topUpToReturn.
  ///
  /// In ar, this message translates to:
  /// **'اشحن لتعود الطلبات'**
  String get topUpToReturn;

  /// No description provided for @stoppedAtWork.
  ///
  /// In ar, this message translates to:
  /// **'وصل رصيدك إلى {amount}. اشحن أي مبلغ وتعود فورًا.'**
  String stoppedAtWork(String amount);

  /// No description provided for @stoppedOffWork.
  ///
  /// In ar, this message translates to:
  /// **'وصل رصيدك إلى {amount}. اشحن أي مبلغ لتبدأ العمل.'**
  String stoppedOffWork(String amount);

  /// No description provided for @weTakeNothing.
  ///
  /// In ar, this message translates to:
  /// **'لا نأخذ منك أي عمولة'**
  String get weTakeNothing;

  /// No description provided for @weTakeNothingFromYou.
  ///
  /// In ar, this message translates to:
  /// **'لا نأخذ منك شيئًا'**
  String get weTakeNothingFromYou;

  /// No description provided for @untilDate.
  ///
  /// In ar, this message translates to:
  /// **'حتى {date}'**
  String untilDate(String date);

  /// No description provided for @allPaidIsYours.
  ///
  /// In ar, this message translates to:
  /// **'كل ما يدفعه الزبون لك.'**
  String get allPaidIsYours;

  /// No description provided for @thenWeTake.
  ///
  /// In ar, this message translates to:
  /// **'بعدها نأخذ {rate} من كل رحلة، ونخبرك بالموعد هنا.'**
  String thenWeTake(String rate);

  /// No description provided for @ifItCost.
  ///
  /// In ar, this message translates to:
  /// **'لو كانت العمولة تعمل'**
  String get ifItCost;

  /// No description provided for @ridesThisMonth.
  ///
  /// In ar, this message translates to:
  /// **'رحلاتك هذا الشهر'**
  String get ridesThisMonth;

  /// No description provided for @weWouldHaveTaken.
  ///
  /// In ar, this message translates to:
  /// **'كنا أخذنا منك'**
  String get weWouldHaveTaken;

  /// No description provided for @ifItCostWhat.
  ///
  /// In ar, this message translates to:
  /// **'نكتبها لك من الآن حتى تعرف ما ينتظرك.'**
  String get ifItCostWhat;

  /// No description provided for @whatChangesOn.
  ///
  /// In ar, this message translates to:
  /// **'ماذا يتغير في {date}؟'**
  String whatChangesOn(String date);

  /// No description provided for @whatChangesThen.
  ///
  /// In ar, this message translates to:
  /// **'ماذا يتغير بعدها؟'**
  String get whatChangesThen;

  /// No description provided for @commissionOfEach.
  ///
  /// In ar, this message translates to:
  /// **'عمولتنا من كل رحلة'**
  String get commissionOfEach;

  /// No description provided for @rideFor.
  ///
  /// In ar, this message translates to:
  /// **'رحلة بـ {amount}'**
  String rideFor(String amount);

  /// No description provided for @weTake.
  ///
  /// In ar, this message translates to:
  /// **'نأخذ {amount}'**
  String weTake(String amount);

  /// No description provided for @mostOfDay.
  ///
  /// In ar, this message translates to:
  /// **'أعلى ما نأخذه في اليوم'**
  String get mostOfDay;

  /// No description provided for @noTopUpNow.
  ///
  /// In ar, this message translates to:
  /// **'لا تحتاج إلى الشحن الآن. وبعدها تعمل كالعادة حتى ينزل رصيدك إلى {amount}، ثم تشحن.'**
  String noTopUpNow(String amount);

  /// No description provided for @balanceIsSafe.
  ///
  /// In ar, this message translates to:
  /// **'رصيدك محفوظ'**
  String get balanceIsSafe;

  /// No description provided for @commissionToday.
  ///
  /// In ar, this message translates to:
  /// **'عمولة اليوم'**
  String get commissionToday;

  /// No description provided for @commissionThisMonth.
  ///
  /// In ar, this message translates to:
  /// **'عمولة هذا الشهر'**
  String get commissionThisMonth;

  /// No description provided for @takenOf.
  ///
  /// In ar, this message translates to:
  /// **'{taken} من {cap}'**
  String takenOf(String taken, String cap);

  /// No description provided for @capsWhat.
  ///
  /// In ar, this message translates to:
  /// **'حين تصل إلى الحد لا نأخذ منك أكثر.'**
  String get capsWhat;

  /// No description provided for @dayIsFullWhat.
  ///
  /// In ar, this message translates to:
  /// **'اكتملت عمولة اليوم. رحلاتك حتى الغد كلها لك.'**
  String get dayIsFullWhat;

  /// No description provided for @monthIsFullWhat.
  ///
  /// In ar, this message translates to:
  /// **'اكتملت عمولة هذا الشهر. رحلاتك حتى الشهر القادم كلها لك.'**
  String get monthIsFullWhat;

  /// No description provided for @announcedFrom.
  ///
  /// In ar, this message translates to:
  /// **'من {date}: {changes}. رحلاتك قبل ذلك تبقى على القديم.'**
  String announcedFrom(String date, String changes);

  /// No description provided for @announcedChange.
  ///
  /// In ar, this message translates to:
  /// **'{name} {now} بدل {before}'**
  String announcedChange(String name, String now, String before);

  /// No description provided for @termRate.
  ///
  /// In ar, this message translates to:
  /// **'عمولة الرحلة'**
  String get termRate;

  /// No description provided for @termCapRide.
  ///
  /// In ar, this message translates to:
  /// **'أعلى خصم للرحلة'**
  String get termCapRide;

  /// No description provided for @termCapDay.
  ///
  /// In ar, this message translates to:
  /// **'أعلى خصم لليوم'**
  String get termCapDay;

  /// No description provided for @termCapMonth.
  ///
  /// In ar, this message translates to:
  /// **'أعلى خصم للشهر'**
  String get termCapMonth;

  /// No description provided for @termMargin.
  ///
  /// In ar, this message translates to:
  /// **'ما ينزل إليه الرصيد تحت الصفر'**
  String get termMargin;

  /// No description provided for @dayAndMonth.
  ///
  /// In ar, this message translates to:
  /// **'{day} {month}'**
  String dayAndMonth(String day, String month);

  /// No description provided for @commissionFrom.
  ///
  /// In ar, this message translates to:
  /// **'عمولة {rate} من {price}'**
  String commissionFrom(String rate, String price);

  /// No description provided for @priceOfRide.
  ///
  /// In ar, this message translates to:
  /// **'سعر الرحلة'**
  String get priceOfRide;

  /// No description provided for @leftOfDay.
  ///
  /// In ar, this message translates to:
  /// **'بقي حتى حد اليوم'**
  String get leftOfDay;

  /// No description provided for @leftOfMonth.
  ///
  /// In ar, this message translates to:
  /// **'بقي حتى حد الشهر'**
  String get leftOfMonth;

  /// No description provided for @takenFromBalance.
  ///
  /// In ar, this message translates to:
  /// **'خُصم من رصيدك'**
  String get takenFromBalance;

  /// No description provided for @askAboutThis.
  ///
  /// In ar, this message translates to:
  /// **'لا أفهم هذا الخصم، أسألكم'**
  String get askAboutThis;

  /// No description provided for @myEarnings.
  ///
  /// In ar, this message translates to:
  /// **'دخلي'**
  String get myEarnings;

  /// No description provided for @myEarningsWhat.
  ///
  /// In ar, this message translates to:
  /// **'ما استلمته وما بقي لك'**
  String get myEarningsWhat;

  /// No description provided for @aDay.
  ///
  /// In ar, this message translates to:
  /// **'يوم'**
  String get aDay;

  /// No description provided for @aWeek.
  ///
  /// In ar, this message translates to:
  /// **'أسبوع'**
  String get aWeek;

  /// No description provided for @aMonth.
  ///
  /// In ar, this message translates to:
  /// **'شهر'**
  String get aMonth;

  /// No description provided for @earlier.
  ///
  /// In ar, this message translates to:
  /// **'السابق'**
  String get earlier;

  /// No description provided for @fromRides.
  ///
  /// In ar, this message translates to:
  /// **'من {rides}'**
  String fromRides(String rides);

  /// No description provided for @receivedOfCustomers.
  ///
  /// In ar, this message translates to:
  /// **'استلمت من الزبائن'**
  String get receivedOfCustomers;

  /// No description provided for @rideByRide.
  ///
  /// In ar, this message translates to:
  /// **'رحلة برحلة'**
  String get rideByRide;

  /// No description provided for @dayByDay.
  ///
  /// In ar, this message translates to:
  /// **'يومًا بيوم'**
  String get dayByDay;

  /// No description provided for @weekByWeek.
  ///
  /// In ar, this message translates to:
  /// **'أسبوعًا بأسبوع'**
  String get weekByWeek;

  /// No description provided for @noCommission.
  ///
  /// In ar, this message translates to:
  /// **'بلا عمولة'**
  String get noCommission;

  /// No description provided for @noRidesThatDay.
  ///
  /// In ar, this message translates to:
  /// **'لا رحلات في هذا اليوم.'**
  String get noRidesThatDay;

  /// No description provided for @noRidesThatWeek.
  ///
  /// In ar, this message translates to:
  /// **'لا رحلات في هذا الأسبوع.'**
  String get noRidesThatWeek;

  /// No description provided for @noRidesThatMonth.
  ///
  /// In ar, this message translates to:
  /// **'لا رحلات في هذا الشهر.'**
  String get noRidesThatMonth;

  /// No description provided for @firstRideOn.
  ///
  /// In ar, this message translates to:
  /// **'أول رحلة لك مع نوينا كانت في {date}.'**
  String firstRideOn(String date);

  /// No description provided for @withoutPetrol.
  ///
  /// In ar, this message translates to:
  /// **'لا نحسب هنا البنزين ومصاريف السيارة.'**
  String get withoutPetrol;

  /// No description provided for @earningsFailed.
  ///
  /// In ar, this message translates to:
  /// **'لم نستطع فتح دخلك. كل رحلاتك محفوظة.'**
  String get earningsFailed;

  /// No description provided for @earningsNotRenewed.
  ///
  /// In ar, this message translates to:
  /// **'لم نستطع تحديث دخلك.'**
  String get earningsNotRenewed;

  /// No description provided for @notHereYet.
  ///
  /// In ar, this message translates to:
  /// **'لم يصل هذا إلى هاتفك بعد. يظهر حين يعود الإنترنت.'**
  String get notHereYet;

  /// No description provided for @stayedToday.
  ///
  /// In ar, this message translates to:
  /// **'بقي لك اليوم'**
  String get stayedToday;

  /// No description provided for @ridesOfToday.
  ///
  /// In ar, this message translates to:
  /// **'رحلات اليوم'**
  String get ridesOfToday;

  /// No description provided for @balanceFailed.
  ///
  /// In ar, this message translates to:
  /// **'لم نستطع فتح رصيدك. رصيدك محفوظ كما هو.'**
  String get balanceFailed;

  /// No description provided for @lastArrived.
  ///
  /// In ar, this message translates to:
  /// **'هذا آخر ما وصل إلى هاتفك، {time}.'**
  String lastArrived(String time);

  /// No description provided for @payStep1.
  ///
  /// In ar, this message translates to:
  /// **'اذهب إلى وكيل، أو إلى مكتبنا.'**
  String get payStep1;

  /// No description provided for @payStep2.
  ///
  /// In ar, this message translates to:
  /// **'أعطه رقم هاتفك والمبلغ نقدًا.'**
  String get payStep2;

  /// No description provided for @payStep3.
  ///
  /// In ar, this message translates to:
  /// **'يظهر المبلغ على هاتفك. أكّده قبل أن تخرج.'**
  String get payStep3;

  /// No description provided for @openUntil.
  ///
  /// In ar, this message translates to:
  /// **'مفتوح حتى {time}'**
  String openUntil(String time);

  /// No description provided for @openAllDay.
  ///
  /// In ar, this message translates to:
  /// **'مفتوح طوال اليوم'**
  String get openAllDay;

  /// No description provided for @openUntilMidnight.
  ///
  /// In ar, this message translates to:
  /// **'مفتوح حتى منتصف الليل'**
  String get openUntilMidnight;

  /// No description provided for @closedOpensAt.
  ///
  /// In ar, this message translates to:
  /// **'مغلق الآن، يفتح {time}'**
  String closedOpensAt(String time);

  /// No description provided for @opensTomorrow.
  ///
  /// In ar, this message translates to:
  /// **'يفتح غدًا {time}'**
  String opensTomorrow(String time);

  /// No description provided for @opensOn.
  ///
  /// In ar, this message translates to:
  /// **'يفتح {day} {time}'**
  String opensOn(String day, String time);

  /// No description provided for @closedTodayAnd.
  ///
  /// In ar, this message translates to:
  /// **'مغلق اليوم، {opens}'**
  String closedTodayAnd(String opens);

  /// No description provided for @closedNowAnd.
  ///
  /// In ar, this message translates to:
  /// **'مغلق الآن، {opens}'**
  String closedNowAnd(String opens);

  /// No description provided for @callIt.
  ///
  /// In ar, this message translates to:
  /// **'اتصل'**
  String get callIt;

  /// No description provided for @callShop.
  ///
  /// In ar, this message translates to:
  /// **'اتصل بـ {shop}'**
  String callShop(String shop);

  /// No description provided for @topUpsStopped.
  ///
  /// In ar, this message translates to:
  /// **'الشحن متوقف الآن. رصيدك محفوظ، ونخبرك هنا حين يعود.'**
  String get topUpsStopped;

  /// No description provided for @topUpsNotBegun.
  ///
  /// In ar, this message translates to:
  /// **'لم يبدأ الشحن بعد. نخبرك هنا حين يبدأ.'**
  String get topUpsNotBegun;

  /// No description provided for @noShops.
  ///
  /// In ar, this message translates to:
  /// **'لا وكلاء في القائمة الآن. نخبرك هنا حين يبدأ أولهم.'**
  String get noShops;

  /// No description provided for @shopsFailed.
  ///
  /// In ar, this message translates to:
  /// **'لم نستطع فتح قائمة الوكلاء.'**
  String get shopsFailed;

  /// No description provided for @shopsOfLastTime.
  ///
  /// In ar, this message translates to:
  /// **'قائمة الوكلاء من آخر مرة. ستحتاج إلى الإنترنت عند الوكيل لتؤكد المبلغ.'**
  String get shopsOfLastTime;

  /// No description provided for @shopsNotRenewed.
  ///
  /// In ar, this message translates to:
  /// **'هذه قائمة آخر مرة، ولم نستطع تحديثها. اتصل بالوكيل قبل أن تذهب إليه.'**
  String get shopsNotRenewed;

  /// No description provided for @didYouPay.
  ///
  /// In ar, this message translates to:
  /// **'هل دفعت المبلغ؟'**
  String get didYouPay;

  /// No description provided for @topUpArrived.
  ///
  /// In ar, this message translates to:
  /// **'وصل الشحن'**
  String get topUpArrived;

  /// No description provided for @timeIsOver.
  ///
  /// In ar, this message translates to:
  /// **'انتهى الوقت'**
  String get timeIsOver;

  /// No description provided for @shopTookItBack.
  ///
  /// In ar, this message translates to:
  /// **'ألغى الوكيل الشحن'**
  String get shopTookItBack;

  /// No description provided for @balanceUnchanged.
  ///
  /// In ar, this message translates to:
  /// **'لم يتغير رصيدك'**
  String get balanceUnchanged;

  /// No description provided for @inCashTo.
  ///
  /// In ar, this message translates to:
  /// **'نقدًا إلى {shop}'**
  String inCashTo(String shop);

  /// No description provided for @answerAfterPaying.
  ///
  /// In ar, this message translates to:
  /// **'أجب بعد أن تدفع. يصير رصيدك {amount} حين تؤكد.'**
  String answerAfterPaying(String amount);

  /// No description provided for @answerNeedsInternet.
  ///
  /// In ar, this message translates to:
  /// **'نحتاج إلى الإنترنت لنسجل جوابك.'**
  String get answerNeedsInternet;

  /// No description provided for @yesPaid.
  ///
  /// In ar, this message translates to:
  /// **'نعم، دفعت {amount}'**
  String yesPaid(String amount);

  /// No description provided for @notThisAmount.
  ///
  /// In ar, this message translates to:
  /// **'لا، ليس هذا المبلغ'**
  String get notThisAmount;

  /// No description provided for @leftToAnswer.
  ///
  /// In ar, this message translates to:
  /// **'بقي {time} للجواب'**
  String leftToAnswer(String time);

  /// No description provided for @grewBy.
  ///
  /// In ar, this message translates to:
  /// **'زاد {amount} من {shop}'**
  String grewBy(String amount, String shop);

  /// No description provided for @tookItBackWhat.
  ///
  /// In ar, this message translates to:
  /// **'لم ندخل شيئًا في رصيدك. إن دفعت {amount}، فاستعدها منه قبل أن تخرج.'**
  String tookItBackWhat(String amount);

  /// No description provided for @timeIsOverWhat.
  ///
  /// In ar, this message translates to:
  /// **'مرّت {time} بلا جواب، فلم نسجل شيئًا. إن دفعت، فاطلب من الوكيل إعادة المال أو كتابة المبلغ من جديد.'**
  String timeIsOverWhat(String time);

  /// No description provided for @declinedWhat.
  ///
  /// In ar, this message translates to:
  /// **'لم نضف شيئًا. اطلب من الوكيل كتابة المبلغ الصحيح، أو إعادة المال.'**
  String get declinedWhat;

  /// No description provided for @didYouPayAmount.
  ///
  /// In ar, this message translates to:
  /// **'هل دفعت {amount}؟'**
  String didYouPayAmount(String amount);

  /// No description provided for @waitsForYou.
  ///
  /// In ar, this message translates to:
  /// **'ينتظر تأكيدك، بقي {time}'**
  String waitsForYou(String time);

  /// No description provided for @minutesLeft.
  ///
  /// In ar, this message translates to:
  /// **'{count, plural, =1{دقيقة واحدة} =2{دقيقتان} few{{count} دقائق} many{{count} دقيقة} other{{count} دقيقة}}'**
  String minutesLeft(int count);

  /// No description provided for @secondsOnly.
  ///
  /// In ar, this message translates to:
  /// **'{count, plural, =0{لحظة} =1{ثانية واحدة} =2{ثانيتان} few{{count} ثوانٍ} many{{count} ثانية} other{{count} ثانية}}'**
  String secondsOnly(int count);

  /// No description provided for @notPaidInFull.
  ///
  /// In ar, this message translates to:
  /// **'لم يدفع كاملًا؟'**
  String get notPaidInFull;

  /// No description provided for @restOfPrice.
  ///
  /// In ar, this message translates to:
  /// **'بقي {amount} من السعر.'**
  String restOfPrice(String amount);

  /// No description provided for @weAskCustomer.
  ///
  /// In ar, this message translates to:
  /// **'نسأل الزبون، وإن صحّ ذلك نعيد لك العمولة كاملة.'**
  String get weAskCustomer;

  /// No description provided for @tellNawaina.
  ///
  /// In ar, this message translates to:
  /// **'أخبر نوينا'**
  String get tellNawaina;

  /// No description provided for @correctReceived.
  ///
  /// In ar, this message translates to:
  /// **'عدّل المبلغ الذي استلمته'**
  String get correctReceived;

  /// No description provided for @customerPaidLess.
  ///
  /// In ar, this message translates to:
  /// **'لم يدفع الزبون كاملًا؟'**
  String get customerPaidLess;

  /// No description provided for @howMuchPaid.
  ///
  /// In ar, this message translates to:
  /// **'كم دفع الزبون؟'**
  String get howMuchPaid;

  /// No description provided for @lessThanPrice.
  ///
  /// In ar, this message translates to:
  /// **'اكتب أقل من السعر'**
  String get lessThanPrice;

  /// No description provided for @reportTooLate.
  ///
  /// In ar, this message translates to:
  /// **'مرّ وقت طويل على هذه الرحلة، فلم نعد نستطيع أن نسأل الزبون عنها.'**
  String get reportTooLate;

  /// No description provided for @reportSent.
  ///
  /// In ar, this message translates to:
  /// **'وصلنا بلاغك'**
  String get reportSent;

  /// No description provided for @reportSentWhat.
  ///
  /// In ar, this message translates to:
  /// **'نسأل الزبون. إن صحّ ذلك، نعيد لك العمولة كاملة، {amount}. تجد الجواب في «رحلاتي».'**
  String reportSentWhat(String amount);

  /// No description provided for @reportSentFree.
  ///
  /// In ar, this message translates to:
  /// **'نسأل الزبون. تجد الجواب في «رحلاتي».'**
  String get reportSentFree;

  /// No description provided for @reportYes.
  ///
  /// In ar, this message translates to:
  /// **'أعدنا لك العمولة'**
  String get reportYes;

  /// No description provided for @reportYesWhat.
  ///
  /// In ar, this message translates to:
  /// **'تأكدنا أن الزبون لم يدفع كاملًا. أعدنا {amount} إلى رصيدك.'**
  String reportYesWhat(String amount);

  /// No description provided for @commissionBackAfterAll.
  ///
  /// In ar, this message translates to:
  /// **'أعدنا {amount} إلى رصيدك. تجد السبب في «رصيدي».'**
  String commissionBackAfterAll(String amount);

  /// No description provided for @reportTrue.
  ///
  /// In ar, this message translates to:
  /// **'تأكدنا من بلاغك'**
  String get reportTrue;

  /// No description provided for @reportTrueWhat.
  ///
  /// In ar, this message translates to:
  /// **'تأكدنا أن الزبون لم يدفع كاملًا. لم نأخذ منك عمولة على هذه الرحلة.'**
  String get reportTrueWhat;

  /// No description provided for @reportNo.
  ///
  /// In ar, this message translates to:
  /// **'بقيت العمولة كما هي'**
  String get reportNo;

  /// No description provided for @reportNoShort.
  ///
  /// In ar, this message translates to:
  /// **'بقيت العمولة'**
  String get reportNoShort;

  /// No description provided for @nothingGivenBack.
  ///
  /// In ar, this message translates to:
  /// **'0، أعدناها لك'**
  String get nothingGivenBack;

  /// No description provided for @didYouReceive.
  ///
  /// In ar, this message translates to:
  /// **'هل استلمت المبلغ؟'**
  String get didYouReceive;

  /// No description provided for @didYouReceiveAmount.
  ///
  /// In ar, this message translates to:
  /// **'هل استلمت {amount}؟'**
  String didYouReceiveAmount(String amount);

  /// No description provided for @inCashFrom.
  ///
  /// In ar, this message translates to:
  /// **'نقدًا من {name}'**
  String inCashFrom(String name);

  /// No description provided for @ourOffice.
  ///
  /// In ar, this message translates to:
  /// **'مكتب نوينا'**
  String get ourOffice;

  /// No description provided for @answerAfterCounting.
  ///
  /// In ar, this message translates to:
  /// **'أجب بعد أن تعدّ المال في يدك. يصير رصيدك {amount} حين تؤكد.'**
  String answerAfterCounting(String amount);

  /// No description provided for @yesReceived.
  ///
  /// In ar, this message translates to:
  /// **'نعم، استلمت {amount}'**
  String yesReceived(String amount);

  /// No description provided for @moneyGivenBack.
  ///
  /// In ar, this message translates to:
  /// **'أعدنا لك المال'**
  String get moneyGivenBack;

  /// No description provided for @shrankBy.
  ///
  /// In ar, this message translates to:
  /// **'نقص {amount}، وهي الآن معك'**
  String shrankBy(String amount);

  /// No description provided for @teamTookItBack.
  ///
  /// In ar, this message translates to:
  /// **'ألغى الموظف الاستعادة'**
  String get teamTookItBack;

  /// No description provided for @teamTookItBackWhat.
  ///
  /// In ar, this message translates to:
  /// **'لم نخصم شيئًا من رصيدك. إن أخذت {amount}، فأعدها إلى الموظف.'**
  String teamTookItBackWhat(String amount);

  /// No description provided for @timeIsOverPayout.
  ///
  /// In ar, this message translates to:
  /// **'مرّت {time} بلا جواب، فلم نسجل شيئًا. اطلب من الموظف أن يعيدها.'**
  String timeIsOverPayout(String time);

  /// No description provided for @declinedPayout.
  ///
  /// In ar, this message translates to:
  /// **'لم نخصم شيئًا. اطلب من الموظف كتابة المبلغ الصحيح.'**
  String get declinedPayout;

  /// No description provided for @balanceChangedMeanwhile.
  ///
  /// In ar, this message translates to:
  /// **'تغيّر رصيدك أثناء الانتظار، فلم نخصم شيئًا. أعد {amount} إلى الموظف، واطلب منه كتابة المبلغ من جديد.'**
  String balanceChangedMeanwhile(String amount);

  /// No description provided for @takeBalanceHome.
  ///
  /// In ar, this message translates to:
  /// **'أريد استعادة رصيدي'**
  String get takeBalanceHome;

  /// No description provided for @takeHome.
  ///
  /// In ar, this message translates to:
  /// **'استعادة رصيدك'**
  String get takeHome;

  /// No description provided for @youCanTake.
  ///
  /// In ar, this message translates to:
  /// **'يمكنك استعادة'**
  String get youCanTake;

  /// No description provided for @restIsGift.
  ///
  /// In ar, this message translates to:
  /// **'من رصيدك {amount}. الباقي هدية منا، تستعمله في العمل.'**
  String restIsGift(String amount);

  /// No description provided for @restIsSmall.
  ///
  /// In ar, this message translates to:
  /// **'أصغر ورقة 10 ل.س، فيبقى {amount} في رصيدك'**
  String restIsSmall(String amount);

  /// No description provided for @allWasPaidIn.
  ///
  /// In ar, this message translates to:
  /// **'دفعتها أنت ولم تستعملها'**
  String get allWasPaidIn;

  /// No description provided for @comeToOffice.
  ///
  /// In ar, this message translates to:
  /// **'تعال إلى مكتبنا ومعك هويتك. نعطيك المال، وتؤكد على هاتفك.'**
  String get comeToOffice;

  /// No description provided for @weAdded.
  ///
  /// In ar, this message translates to:
  /// **'أضفنا إلى رصيدك'**
  String get weAdded;

  /// No description provided for @weDeducted.
  ///
  /// In ar, this message translates to:
  /// **'خصمنا من رصيدك'**
  String get weDeducted;

  /// No description provided for @topUpTakenBack.
  ///
  /// In ar, this message translates to:
  /// **'ألغينا شحنًا من {shop}'**
  String topUpTakenBack(String shop);

  /// No description provided for @payoutTakenBack.
  ///
  /// In ar, this message translates to:
  /// **'ألغينا استعادة رصيدك'**
  String get payoutTakenBack;

  /// No description provided for @balanceGivenBack.
  ///
  /// In ar, this message translates to:
  /// **'أعدنا لك من رصيدك'**
  String get balanceGivenBack;

  /// No description provided for @youReceivedCash.
  ///
  /// In ar, this message translates to:
  /// **'استلمت نقدًا'**
  String get youReceivedCash;

  /// No description provided for @whoGaveIt.
  ///
  /// In ar, this message translates to:
  /// **'سلّمها'**
  String get whoGaveIt;

  /// No description provided for @theReason.
  ///
  /// In ar, this message translates to:
  /// **'السبب'**
  String get theReason;

  /// No description provided for @whoWroteIt.
  ///
  /// In ar, this message translates to:
  /// **'سجّلها'**
  String get whoWroteIt;

  /// No description provided for @whoApprovedIt.
  ///
  /// In ar, this message translates to:
  /// **'وافق عليها'**
  String get whoApprovedIt;

  /// No description provided for @lineGone.
  ///
  /// In ar, this message translates to:
  /// **'أُلغي هذا السطر بسطر جديد.'**
  String get lineGone;

  /// No description provided for @commissionLineGone.
  ///
  /// In ar, this message translates to:
  /// **'أعدنا هذه العمولة بسطر جديد.'**
  String get commissionLineGone;

  /// No description provided for @emergency.
  ///
  /// In ar, this message translates to:
  /// **'طوارئ'**
  String get emergency;

  /// No description provided for @inDanger.
  ///
  /// In ar, this message translates to:
  /// **'هل أنت في خطر؟'**
  String get inDanger;

  /// No description provided for @callPolice.
  ///
  /// In ar, this message translates to:
  /// **'اتصل بالشرطة'**
  String get callPolice;

  /// No description provided for @weSendPlace.
  ///
  /// In ar, this message translates to:
  /// **'ونرسل مكانك إلى فريق نوينا فورًا.'**
  String get weSendPlace;

  /// No description provided for @weSendPlaceLater.
  ///
  /// In ar, this message translates to:
  /// **'المكالمة تعمل بلا إنترنت. ونرسل مكانك إلى فريق نوينا حين يعود.'**
  String get weSendPlaceLater;

  /// No description provided for @tellPolice.
  ///
  /// In ar, this message translates to:
  /// **'قل للشرطة'**
  String get tellPolice;

  /// No description provided for @iAmNear.
  ///
  /// In ar, this message translates to:
  /// **'أنا قرب'**
  String get iAmNear;

  /// No description provided for @myWay.
  ///
  /// In ar, this message translates to:
  /// **'طريقي'**
  String get myWay;

  /// No description provided for @fromPlaceTo.
  ///
  /// In ar, this message translates to:
  /// **'من {from} إلى {to}'**
  String fromPlaceTo(String from, String to);

  /// No description provided for @itsPlate.
  ///
  /// In ar, this message translates to:
  /// **'اللوحة'**
  String get itsPlate;

  /// No description provided for @callForHelp.
  ///
  /// In ar, this message translates to:
  /// **'طلب المساعدة'**
  String get callForHelp;

  /// No description provided for @askedForHelp.
  ///
  /// In ar, this message translates to:
  /// **'طلبت المساعدة'**
  String get askedForHelp;

  /// No description provided for @openIt.
  ///
  /// In ar, this message translates to:
  /// **'افتح'**
  String get openIt;

  /// No description provided for @withYouNow.
  ///
  /// In ar, this message translates to:
  /// **'معك الآن {name}'**
  String withYouNow(String name);

  /// No description provided for @followedWhat.
  ///
  /// In ar, this message translates to:
  /// **'يرى الفريق مكانك على الخريطة، وستصلك مكالمة منه.'**
  String get followedWhat;

  /// No description provided for @followedPlaceless.
  ///
  /// In ar, this message translates to:
  /// **'ستصلك مكالمة من الفريق. قل فيها أين أنت، فلا نعرف مكانك.'**
  String get followedPlaceless;

  /// No description provided for @helpSending.
  ///
  /// In ar, this message translates to:
  /// **'نرسل مكانك'**
  String get helpSending;

  /// No description provided for @stayOnLine.
  ///
  /// In ar, this message translates to:
  /// **'ابقَ على الخط مع الشرطة.'**
  String get stayOnLine;

  /// No description provided for @helpRinging.
  ///
  /// In ar, this message translates to:
  /// **'وصل مكانك إلى فريق نوينا'**
  String get helpRinging;

  /// No description provided for @helpRingingWhat.
  ///
  /// In ar, this message translates to:
  /// **'نرن الآن عند فريقنا. ابقَ على الخط مع الشرطة.'**
  String get helpRingingWhat;

  /// No description provided for @helpUnanswered.
  ///
  /// In ar, this message translates to:
  /// **'وصل مكانك، ولم يجب أحد بعد'**
  String get helpUnanswered;

  /// No description provided for @helpUnansweredPlaceless.
  ///
  /// In ar, this message translates to:
  /// **'وصل نداؤك، ولم يجب أحد بعد'**
  String get helpUnansweredPlaceless;

  /// No description provided for @helpUnansweredWhat.
  ///
  /// In ar, this message translates to:
  /// **'نرن الآن عند الفريق كله. لا تنتظرنا، اتصل بالشرطة.'**
  String get helpUnansweredWhat;

  /// No description provided for @helpAbandoned.
  ///
  /// In ar, this message translates to:
  /// **'انقطع الاتصال مع {name}، ونرن عند الجميع'**
  String helpAbandoned(String name);

  /// No description provided for @helpAbandonedWhat.
  ///
  /// In ar, this message translates to:
  /// **'لا تنتظرنا، اتصل بالشرطة. مكانك ما زال يصلنا.'**
  String get helpAbandonedWhat;

  /// No description provided for @helpUnsent.
  ///
  /// In ar, this message translates to:
  /// **'لا إنترنت، فلم يصل مكانك بعد'**
  String get helpUnsent;

  /// No description provided for @helpUnsentWhat.
  ///
  /// In ar, this message translates to:
  /// **'اتصل بالشرطة، المكالمة تعمل بلا إنترنت. نرسل مكانك وحدنا حين يعود.'**
  String get helpUnsentWhat;

  /// No description provided for @helpCut.
  ///
  /// In ar, this message translates to:
  /// **'انقطع الإنترنت بعد أن وصل نداؤك'**
  String get helpCut;

  /// No description provided for @helpPlaceless.
  ///
  /// In ar, this message translates to:
  /// **'وصل نداؤك، ولا نعرف مكانك'**
  String get helpPlaceless;

  /// No description provided for @andPlaceless.
  ///
  /// In ar, this message translates to:
  /// **'{what}، ولا نعرف مكانك'**
  String andPlaceless(String what);

  /// No description provided for @helpPlacelessRefused.
  ///
  /// In ar, this message translates to:
  /// **'قل للشرطة أين أنت. هاتفك لا يسمح لنا بمكانك.'**
  String get helpPlacelessRefused;

  /// No description provided for @helpPlacelessWhat.
  ///
  /// In ar, this message translates to:
  /// **'قل للشرطة أين أنت. هاتفك لا يجد مكانك بعد.'**
  String get helpPlacelessWhat;

  /// No description provided for @allowPlace.
  ///
  /// In ar, this message translates to:
  /// **'اسمح بمكاني'**
  String get allowPlace;

  /// No description provided for @callTeam.
  ///
  /// In ar, this message translates to:
  /// **'اتصل بفريق نوينا'**
  String get callTeam;

  /// No description provided for @fineNow.
  ///
  /// In ar, this message translates to:
  /// **'أنا بخير الآن'**
  String get fineNow;

  /// No description provided for @fineArrived.
  ///
  /// In ar, this message translates to:
  /// **'وصلنا أنك بخير'**
  String get fineArrived;

  /// No description provided for @fineArrivedWhat.
  ///
  /// In ar, this message translates to:
  /// **'يتصل بك الفريق ليتأكد منك، ثم يغلق النداء.'**
  String get fineArrivedWhat;

  /// No description provided for @fineHeard.
  ///
  /// In ar, this message translates to:
  /// **'وصلنا أنك بخير. يتصل بك الفريق ليتأكد منك، ثم يغلق النداء.'**
  String get fineHeard;

  /// No description provided for @fineLater.
  ///
  /// In ar, this message translates to:
  /// **'نخبر الفريق أنك بخير حين يعود الإنترنت.'**
  String get fineLater;

  /// No description provided for @pressedAt.
  ///
  /// In ar, this message translates to:
  /// **'ضغطت الزر {time}.'**
  String pressedAt(String time);

  /// No description provided for @captainNotTold.
  ///
  /// In ar, this message translates to:
  /// **'لا نخبر الكابتن بذلك.'**
  String get captainNotTold;

  /// No description provided for @customerNotTold.
  ///
  /// In ar, this message translates to:
  /// **'لا نخبر الزبون بذلك.'**
  String get customerNotTold;

  /// No description provided for @helpClosed.
  ///
  /// In ar, this message translates to:
  /// **'أُغلق النداء'**
  String get helpClosed;

  /// No description provided for @helpClosedWhat.
  ///
  /// In ar, this message translates to:
  /// **'إن احتجت إلينا، الزر في مكانه.'**
  String get helpClosedWhat;

  /// No description provided for @backToTheRide.
  ///
  /// In ar, this message translates to:
  /// **'عد إلى الرحلة'**
  String get backToTheRide;

  /// No description provided for @goBack.
  ///
  /// In ar, this message translates to:
  /// **'ارجع'**
  String get goBack;

  /// No description provided for @sendingPlaceText.
  ///
  /// In ar, this message translates to:
  /// **'نرسل مكانك إلى فريق نوينا.'**
  String get sendingPlaceText;

  /// No description provided for @sendPlaceToFamily.
  ///
  /// In ar, this message translates to:
  /// **'أرسل مكاني إلى أهلي'**
  String get sendPlaceToFamily;

  /// No description provided for @needHelp.
  ///
  /// In ar, this message translates to:
  /// **'أحتاج إلى مساعدة'**
  String get needHelp;

  /// No description provided for @iAmNearPlace.
  ///
  /// In ar, this message translates to:
  /// **'أنا قرب {place}.'**
  String iAmNearPlace(String place);

  /// No description provided for @iAmAtPoint.
  ///
  /// In ar, this message translates to:
  /// **'أنا هنا على الخريطة: {link}'**
  String iAmAtPoint(String link);

  /// No description provided for @iAmOnWay.
  ///
  /// In ar, this message translates to:
  /// **'أنا على الطريق من {from} إلى {to}.'**
  String iAmOnWay(String from, String to);

  /// No description provided for @inThisCar.
  ///
  /// In ar, this message translates to:
  /// **'أنا في {car}، لوحتها {plate}.'**
  String inThisCar(String car, String plate);

  /// No description provided for @followHere.
  ///
  /// In ar, this message translates to:
  /// **'تابعوني هنا:'**
  String get followHere;

  /// No description provided for @shareRide.
  ///
  /// In ar, this message translates to:
  /// **'شارك رحلتك'**
  String get shareRide;

  /// No description provided for @familySees.
  ///
  /// In ar, this message translates to:
  /// **'أهلك يرون رحلتك'**
  String get familySees;

  /// No description provided for @shareComing.
  ///
  /// In ar, this message translates to:
  /// **'يأتيني الكابتن {name}، {car}، لوحة {plate}.'**
  String shareComing(String name, String car, String plate);

  /// No description provided for @shareRiding.
  ///
  /// In ar, this message translates to:
  /// **'أنا مع الكابتن {name}، {car}، لوحة {plate}.'**
  String shareRiding(String name, String car, String plate);

  /// No description provided for @shareGoes.
  ///
  /// In ar, this message translates to:
  /// **'نوينا الذهاب…'**
  String get shareGoes;

  /// No description provided for @shareGoing.
  ///
  /// In ar, this message translates to:
  /// **'نوينا… وصرت في الطريق'**
  String get shareGoing;

  /// No description provided for @shareGoal.
  ///
  /// In ar, this message translates to:
  /// **'وجهتي {place}.'**
  String shareGoal(String place);

  /// No description provided for @shareGoalIn.
  ///
  /// In ar, this message translates to:
  /// **'وجهتي {place}، وأصل خلال {minutes} تقريبًا.'**
  String shareGoalIn(String place, String minutes);

  /// No description provided for @followTheCar.
  ///
  /// In ar, this message translates to:
  /// **'تابعوا السيارة على الخريطة:'**
  String get followTheCar;

  /// No description provided for @shareNote.
  ///
  /// In ar, this message translates to:
  /// **'من يفتح الرابط يرى السيارة حتى تصل، ثم يرى أنك وصلت لساعتين فقط.'**
  String get shareNote;

  /// No description provided for @sendIt.
  ///
  /// In ar, this message translates to:
  /// **'أرسلها'**
  String get sendIt;

  /// No description provided for @sharedWhat.
  ///
  /// In ar, this message translates to:
  /// **'كل من عنده الرابط يرى السيارة على الخريطة، واسم الكابتن ولوحته.'**
  String get sharedWhat;

  /// No description provided for @sendToAnother.
  ///
  /// In ar, this message translates to:
  /// **'أرسل الرابط إلى شخص آخر'**
  String get sendToAnother;

  /// No description provided for @stopSharing.
  ///
  /// In ar, this message translates to:
  /// **'أوقف المشاركة'**
  String get stopSharing;

  /// No description provided for @shareOffline.
  ///
  /// In ar, this message translates to:
  /// **'نحتاج إلى الإنترنت لنصنع الرابط.'**
  String get shareOffline;

  /// No description provided for @stopShareOffline.
  ///
  /// In ar, this message translates to:
  /// **'الرابط ما زال يعمل. نحتاج إلى الإنترنت لنوقفه.'**
  String get stopShareOffline;

  /// No description provided for @positionLost.
  ///
  /// In ar, this message translates to:
  /// **'لم يصلنا مكان السيارة منذ {minutes}. تتحرك وحدها حين تعود الشبكة.'**
  String positionLost(String minutes);

  /// No description provided for @areaUnsafe.
  ///
  /// In ar, this message translates to:
  /// **'المنطقة خطرة'**
  String get areaUnsafe;

  /// No description provided for @neverCounts.
  ///
  /// In ar, this message translates to:
  /// **'لا يؤثر عليك أبدًا'**
  String get neverCounts;

  /// No description provided for @carBrokeNow.
  ///
  /// In ar, this message translates to:
  /// **'السيارة تعطلت'**
  String get carBrokeNow;

  /// No description provided for @roadClosed.
  ///
  /// In ar, this message translates to:
  /// **'الطريق مغلق'**
  String get roadClosed;

  /// No description provided for @sudden.
  ///
  /// In ar, this message translates to:
  /// **'ظرف طارئ'**
  String get sudden;

  /// No description provided for @youLeft.
  ///
  /// In ar, this message translates to:
  /// **'تركت الرحلة'**
  String get youLeft;

  /// No description provided for @safetyFirst.
  ///
  /// In ar, this message translates to:
  /// **'سلامتك أولًا. لا يؤثر هذا على تقييمك ولا على طلباتك.'**
  String get safetyFirst;

  /// No description provided for @anotherCarFor.
  ///
  /// In ar, this message translates to:
  /// **'نبحث ل{name} عن سيارة أخرى.'**
  String anotherCarFor(String name);

  /// No description provided for @writeToThem.
  ///
  /// In ar, this message translates to:
  /// **'راسله'**
  String get writeToThem;

  /// No description provided for @numberHiddenFromCaptain.
  ///
  /// In ar, this message translates to:
  /// **'رقمك لا يظهر للكابتن. تُغلق المحادثة بعد الرحلة، وتُمحى بعد {days}.'**
  String numberHiddenFromCaptain(String days);

  /// No description provided for @numberHiddenFromCustomer.
  ///
  /// In ar, this message translates to:
  /// **'رقمك لا يظهر للزبون. تُغلق المحادثة بعد الرحلة، وتُمحى بعد {days}.'**
  String numberHiddenFromCustomer(String days);

  /// No description provided for @afterDays.
  ///
  /// In ar, this message translates to:
  /// **'{count, plural, =1{يوم واحد} =2{يومين} few{{count} أيام} many{{count} يومًا} other{{count} يوم}}'**
  String afterDays(int count);

  /// No description provided for @messageWaits.
  ///
  /// In ar, this message translates to:
  /// **'تنتظر الإنترنت'**
  String get messageWaits;

  /// No description provided for @messageLate.
  ///
  /// In ar, this message translates to:
  /// **'لم تصل. انتهت الرحلة.'**
  String get messageLate;

  /// No description provided for @messageLost.
  ///
  /// In ar, this message translates to:
  /// **'{count, plural, =1{لم تصل رسالتك إلى {name}: «{text}»} =2{لم تصل رسالتان إلى {name}، آخرهما: «{text}»} few{لم تصل {count} رسائل إلى {name}، آخرها: «{text}»} many{لم تصل {count} رسالة إلى {name}، آخرها: «{text}»} other{لم تصل {count} رسالة إلى {name}، آخرها: «{text}»}}'**
  String messageLost(int count, String name, String text);

  /// No description provided for @messageNotYet.
  ///
  /// In ar, this message translates to:
  /// **'لم نتأكد بعد من وصول رسالتك إلى {name}: «{text}»'**
  String messageNotYet(String name, String text);

  /// No description provided for @messageFailed.
  ///
  /// In ar, this message translates to:
  /// **'لم تصل. أرسلها مرة ثانية'**
  String get messageFailed;

  /// No description provided for @messageSending.
  ///
  /// In ar, this message translates to:
  /// **'تُرسل الآن'**
  String get messageSending;

  /// No description provided for @chatClosedAt.
  ///
  /// In ar, this message translates to:
  /// **'انتهت الرحلة {time}، وأُغلقت المحادثة.'**
  String chatClosedAt(String time);

  /// No description provided for @chatClosed.
  ///
  /// In ar, this message translates to:
  /// **'انتهت الرحلة، وأُغلقت المحادثة.'**
  String get chatClosed;

  /// No description provided for @teamTellsCaptain.
  ///
  /// In ar, this message translates to:
  /// **'تحتاج شيئًا من هذه الرحلة؟ فريق نوينا ينقل كلامك إلى الكابتن.'**
  String get teamTellsCaptain;

  /// No description provided for @teamTellsCustomer.
  ///
  /// In ar, this message translates to:
  /// **'تحتاج شيئًا من هذه الرحلة؟ فريق نوينا ينقل كلامك إلى الزبون.'**
  String get teamTellsCustomer;

  /// No description provided for @writeToTeam.
  ///
  /// In ar, this message translates to:
  /// **'اكتب لفريق نوينا'**
  String get writeToTeam;

  /// No description provided for @sendsAlone.
  ///
  /// In ar, this message translates to:
  /// **'تُرسل رسالتك وحدها حين يعود.'**
  String get sendsAlone;

  /// No description provided for @messagesComeLater.
  ///
  /// In ar, this message translates to:
  /// **'ما كُتب هنا من قبل يظهر حين يعود.'**
  String get messagesComeLater;

  /// No description provided for @writeMessage.
  ///
  /// In ar, this message translates to:
  /// **'اكتب رسالة'**
  String get writeMessage;

  /// No description provided for @sendMessage.
  ///
  /// In ar, this message translates to:
  /// **'أرسل'**
  String get sendMessage;

  /// No description provided for @messageTooLong.
  ///
  /// In ar, this message translates to:
  /// **'رسالتك طويلة. اجعلها 500 حرف على الأكثر، أو أرسلها في رسالتين.'**
  String get messageTooLong;

  /// No description provided for @you.
  ///
  /// In ar, this message translates to:
  /// **'أنت'**
  String get you;

  /// No description provided for @quickComing.
  ///
  /// In ar, this message translates to:
  /// **'أنا قادم'**
  String get quickComing;

  /// No description provided for @quickWait.
  ///
  /// In ar, this message translates to:
  /// **'انتظرني دقيقتين'**
  String get quickWait;

  /// No description provided for @quickWhereAreYou.
  ///
  /// In ar, this message translates to:
  /// **'أين أنت؟'**
  String get quickWhereAreYou;

  /// No description provided for @quickHere.
  ///
  /// In ar, this message translates to:
  /// **'وصلت'**
  String get quickHere;

  /// No description provided for @quickTwoMinutes.
  ///
  /// In ar, this message translates to:
  /// **'دقيقتان وأصل'**
  String get quickTwoMinutes;

  /// No description provided for @quickWhereDoYouStand.
  ///
  /// In ar, this message translates to:
  /// **'أين تقف؟'**
  String get quickWhereDoYouStand;

  /// No description provided for @answerIt.
  ///
  /// In ar, this message translates to:
  /// **'رد'**
  String get answerIt;

  /// No description provided for @nameAndCount.
  ///
  /// In ar, this message translates to:
  /// **'{name}، {count, plural, =2{رسالتان} few{{count} رسائل} many{{count} رسالة} other{{count} رسالة}}'**
  String nameAndCount(String name, int count);

  /// No description provided for @teamNote.
  ///
  /// In ar, this message translates to:
  /// **'هنا كل ما كتبته لنا وكل ما أجبناك به. تُمحى كل رسالة بعد {days}.'**
  String teamNote(String days);

  /// No description provided for @teamHasIt.
  ///
  /// In ar, this message translates to:
  /// **'وصلتنا رسالتك. يرد عليك أحد الفريق هنا.'**
  String get teamHasIt;

  /// No description provided for @nameOfNawaina.
  ///
  /// In ar, this message translates to:
  /// **'{name} من نوينا'**
  String nameOfNawaina(String name);

  /// No description provided for @quickComplaint.
  ///
  /// In ar, this message translates to:
  /// **'أين وصلت شكواي؟'**
  String get quickComplaint;

  /// No description provided for @quickPrice.
  ///
  /// In ar, this message translates to:
  /// **'سؤال عن السعر'**
  String get quickPrice;

  /// No description provided for @quickApp.
  ///
  /// In ar, this message translates to:
  /// **'مشكلة في التطبيق'**
  String get quickApp;

  /// No description provided for @quickNoOrders.
  ///
  /// In ar, this message translates to:
  /// **'لا تصلني طلبات'**
  String get quickNoOrders;

  /// No description provided for @quickMap.
  ///
  /// In ar, this message translates to:
  /// **'مشكلة في الخريطة'**
  String get quickMap;

  /// No description provided for @quickOtherCar.
  ///
  /// In ar, this message translates to:
  /// **'أريد تغيير سيارتي'**
  String get quickOtherCar;

  /// No description provided for @teamAnswersHere.
  ///
  /// In ar, this message translates to:
  /// **'نرد عليك هنا في التطبيق'**
  String get teamAnswersHere;

  /// No description provided for @teamAnswered.
  ///
  /// In ar, this message translates to:
  /// **'وصلك جواب من فريق نوينا'**
  String get teamAnswered;

  /// No description provided for @howWasRideWith.
  ///
  /// In ar, this message translates to:
  /// **'كيف كانت رحلتك مع {name}؟'**
  String howWasRideWith(String name);

  /// No description provided for @howWas.
  ///
  /// In ar, this message translates to:
  /// **'كيف كان {name}؟'**
  String howWas(String name);

  /// No description provided for @starWord.
  ///
  /// In ar, this message translates to:
  /// **'{stars, select, s1{سيئة} s2{أقل من المتوقع} s3{مقبولة} s4{جيدة} other{ممتازة}}'**
  String starWord(String stars);

  /// No description provided for @starsOfFive.
  ///
  /// In ar, this message translates to:
  /// **'{stars} من 5'**
  String starsOfFive(String stars);

  /// No description provided for @thankYou.
  ///
  /// In ar, this message translates to:
  /// **'شكرًا لك'**
  String get thankYou;

  /// No description provided for @lowIsRead.
  ///
  /// In ar, this message translates to:
  /// **'نقرأ كل تقييم منخفض. لا يعرف الكابتن من كتبه.'**
  String get lowIsRead;

  /// No description provided for @ratingReachesCaptain.
  ///
  /// In ar, this message translates to:
  /// **'يصل تقييمك إلى الكابتن مجموعًا مع غيره، بلا اسمك.'**
  String get ratingReachesCaptain;

  /// No description provided for @ratingReachesThem.
  ///
  /// In ar, this message translates to:
  /// **'يصل إليه مجموعًا مع غيره، بلا اسمك.'**
  String get ratingReachesThem;

  /// No description provided for @ratingSeenByCaptains.
  ///
  /// In ar, this message translates to:
  /// **'يراه الكباتن مجموعًا مع غيره، بلا اسمك.'**
  String get ratingSeenByCaptains;

  /// No description provided for @rateUntilDate.
  ///
  /// In ar, this message translates to:
  /// **'يمكنك التقييم حتى {date}.'**
  String rateUntilDate(String date);

  /// No description provided for @sendRating.
  ///
  /// In ar, this message translates to:
  /// **'أرسل التقييم'**
  String get sendRating;

  /// No description provided for @later.
  ///
  /// In ar, this message translates to:
  /// **'لاحقًا'**
  String get later;

  /// No description provided for @ratingTimeOver.
  ///
  /// In ar, this message translates to:
  /// **'انتهت مدة التقييم.'**
  String get ratingTimeOver;

  /// No description provided for @tagOfCaptain.
  ///
  /// In ar, this message translates to:
  /// **'{tag, select, clean_car{سيارة نظيفة} calm_driving{قيادة هادئة} polite{كابتن لبق} on_time{وصل بسرعة} late{تأخر} fast_driving{قيادة مسرعة} dirty_car{سيارة غير نظيفة} asked_for_more{طلب سعرًا أعلى} other{تعامل غير لائق}}'**
  String tagOfCaptain(String tag);

  /// No description provided for @tagOfCustomer.
  ///
  /// In ar, this message translates to:
  /// **'{tag, select, polite{لبق} was_ready{كان جاهزًا} clear_address{عنوان واضح} kept_waiting{تأخر عليّ} did_not_pay_all{لم يدفع كاملًا} wrong_address{عنوان غير صحيح} other{تعامل غير لائق}}'**
  String tagOfCustomer(String tag);

  /// No description provided for @isNew.
  ///
  /// In ar, this message translates to:
  /// **'جديد'**
  String get isNew;

  /// No description provided for @averageIs.
  ///
  /// In ar, this message translates to:
  /// **'التقييم {average} من 5'**
  String averageIs(String average);

  /// No description provided for @myRating.
  ///
  /// In ar, this message translates to:
  /// **'تقييمي'**
  String get myRating;

  /// No description provided for @averageOfLast.
  ///
  /// In ar, this message translates to:
  /// **'{count, plural, few{معدل آخر {count} تقييمات} many{معدل آخر {count} تقييمًا} other{معدل آخر {count} تقييم}}'**
  String averageOfLast(int count);

  /// No description provided for @outOfFive.
  ///
  /// In ar, this message translates to:
  /// **'من 5'**
  String get outOfFive;

  /// No description provided for @whatCustomersSaid.
  ///
  /// In ar, this message translates to:
  /// **'ماذا قال الزبائن؟'**
  String get whatCustomersSaid;

  /// No description provided for @howAverageChanges.
  ///
  /// In ar, this message translates to:
  /// **'لا نظهر من كتب ولا من أي رحلة، لذلك يتغير المعدل ليلًا بعد {count, plural, =1{تقييم جديد واحد} =2{تقييمين جديدين} few{{count} تقييمات جديدة} many{{count} تقييمًا جديدًا} other{{count} تقييم جديد}} على الأقل. ولا يغيّر عدد الطلبات التي تصلك.'**
  String howAverageChanges(int count);

  /// No description provided for @ratingsSoFar.
  ///
  /// In ar, this message translates to:
  /// **'وصلك {count, plural, =1{تقييم واحد} =2{تقييمان} few{{count} تقييمات} many{{count} تقييمًا} other{{count} تقييم}}، وبقي {left, plural, =1{واحد} =2{اثنان} few{{left}} other{{left}}}'**
  String ratingsSoFar(int count, int left);

  /// No description provided for @noRatingsYet.
  ///
  /// In ar, this message translates to:
  /// **'لم يصلك تقييم بعد'**
  String get noRatingsYet;

  /// No description provided for @averageWaits.
  ///
  /// In ar, this message translates to:
  /// **'يظهر المعدل بعد {count, plural, =1{تقييم واحد} =2{تقييمين} few{{count} تقييمات} many{{count} تقييمًا} other{{count} تقييم}}، حتى لا يظلمك تقييم واحد. الآن يرى الزبائن كلمة «جديد» بجانب اسمك.'**
  String averageWaits(int count);

  /// No description provided for @averageShownAfter.
  ///
  /// In ar, this message translates to:
  /// **'يظهر بعد {count, plural, =1{تقييم واحد} =2{تقييمين} few{{count} تقييمات} many{{count} تقييمًا} other{{count} تقييم}}'**
  String averageShownAfter(int count);

  /// No description provided for @complaintTitle.
  ///
  /// In ar, this message translates to:
  /// **'شكوى {number}'**
  String complaintTitle(String number);

  /// No description provided for @kindPaidMore.
  ///
  /// In ar, this message translates to:
  /// **'دفعت أكثر من السعر'**
  String get kindPaidMore;

  /// No description provided for @kindCaptainRude.
  ///
  /// In ar, this message translates to:
  /// **'الكابتن لم يكن لائقًا'**
  String get kindCaptainRude;

  /// No description provided for @kindDriving.
  ///
  /// In ar, this message translates to:
  /// **'الطريق أو القيادة'**
  String get kindDriving;

  /// No description provided for @kindOther.
  ///
  /// In ar, this message translates to:
  /// **'شيء آخر'**
  String get kindOther;

  /// No description provided for @kindNotPaid.
  ///
  /// In ar, this message translates to:
  /// **'لم يدفع كاملًا'**
  String get kindNotPaid;

  /// No description provided for @kindBehaviour.
  ///
  /// In ar, this message translates to:
  /// **'تعامل الزبون'**
  String get kindBehaviour;

  /// No description provided for @kindDamage.
  ///
  /// In ar, this message translates to:
  /// **'ضرر في السيارة'**
  String get kindDamage;

  /// No description provided for @notPaidWhat.
  ///
  /// In ar, this message translates to:
  /// **'تعود إليك العمولة بعد أن نتأكد'**
  String get notPaidWhat;

  /// No description provided for @whatProblem.
  ///
  /// In ar, this message translates to:
  /// **'ما المشكلة؟'**
  String get whatProblem;

  /// No description provided for @problemWithRide.
  ///
  /// In ar, this message translates to:
  /// **'عندي مشكلة في هذه الرحلة'**
  String get problemWithRide;

  /// No description provided for @problemOfCustomer.
  ///
  /// In ar, this message translates to:
  /// **'السعر أو الكابتن أو الطريق'**
  String get problemOfCustomer;

  /// No description provided for @problemOfCaptain.
  ///
  /// In ar, this message translates to:
  /// **'المبلغ أو الزبون أو السيارة'**
  String get problemOfCaptain;

  /// No description provided for @writeWhatHappened.
  ///
  /// In ar, this message translates to:
  /// **'اكتب ماذا حدث'**
  String get writeWhatHappened;

  /// No description provided for @howMuchPaidTo.
  ///
  /// In ar, this message translates to:
  /// **'كم دفعت لـ{name}؟'**
  String howMuchPaidTo(String name);

  /// No description provided for @writeHowMuch.
  ///
  /// In ar, this message translates to:
  /// **'اكتب كم دفعت'**
  String get writeHowMuch;

  /// No description provided for @notMoreThanDue.
  ///
  /// In ar, this message translates to:
  /// **'المبلغ ليس أكثر من المطلوب'**
  String get notMoreThanDue;

  /// No description provided for @yourDiscount.
  ///
  /// In ar, this message translates to:
  /// **'خصمك'**
  String get yourDiscount;

  /// No description provided for @cashDueWas.
  ///
  /// In ar, this message translates to:
  /// **'كان عليك نقدًا'**
  String get cashDueWas;

  /// No description provided for @nothingWasDue.
  ///
  /// In ar, this message translates to:
  /// **'لم يكن عليك شيء'**
  String get nothingWasDue;

  /// No description provided for @youPaidMore.
  ///
  /// In ar, this message translates to:
  /// **'دفعت زيادة'**
  String get youPaidMore;

  /// No description provided for @notAboveDue.
  ///
  /// In ar, this message translates to:
  /// **'كان عليك {amount} نقدًا، وما كتبته ليس أكثر منها. إن كانت المشكلة في شيء آخر، ارجع واختره.'**
  String notAboveDue(String amount);

  /// No description provided for @endsWithZero.
  ///
  /// In ar, this message translates to:
  /// **'اكتب مبلغًا ينتهي بصفر.'**
  String get endsWithZero;

  /// No description provided for @whatDidHeSay.
  ///
  /// In ar, this message translates to:
  /// **'ماذا قال لك؟ (اختياري)'**
  String get whatDidHeSay;

  /// No description provided for @whoReadsComplaint.
  ///
  /// In ar, this message translates to:
  /// **'يقرؤها فريق نوينا، ويسأل الكابتن عن رأيه. لا يظهر له اسمك، لكنه يعرف الرحلة.'**
  String get whoReadsComplaint;

  /// No description provided for @whoReadsProblem.
  ///
  /// In ar, this message translates to:
  /// **'يقرؤها فريق نوينا. ربما نسأل الزبون عن رأيه، بلا رقمك.'**
  String get whoReadsProblem;

  /// No description provided for @sendComplaint.
  ///
  /// In ar, this message translates to:
  /// **'أرسل الشكوى'**
  String get sendComplaint;

  /// No description provided for @sendProblem.
  ///
  /// In ar, this message translates to:
  /// **'أرسل'**
  String get sendProblem;

  /// No description provided for @complaintTooLate.
  ///
  /// In ar, this message translates to:
  /// **'انتهى وقت الشكوى عن هذه الرحلة. اكتب لفريق نوينا، ونساعدك.'**
  String get complaintTooLate;

  /// No description provided for @complaintNotNow.
  ///
  /// In ar, this message translates to:
  /// **'لا تستطيع أن تشتكي من هذه الرحلة. اكتب لفريق نوينا، ونساعدك.'**
  String get complaintNotNow;

  /// No description provided for @yourComplaint.
  ///
  /// In ar, this message translates to:
  /// **'شكواك {number}'**
  String yourComplaint(String number);

  /// No description provided for @complaintAnswered.
  ///
  /// In ar, this message translates to:
  /// **'وصل جوابنا، اقرأه'**
  String get complaintAnswered;

  /// No description provided for @complaintIsLooked.
  ///
  /// In ar, this message translates to:
  /// **'نراجعها، ونجيبك قبل {when}'**
  String complaintIsLooked(String when);

  /// No description provided for @complaintIsLate.
  ///
  /// In ar, this message translates to:
  /// **'تأخرنا عليك، وهي الآن عند المالك'**
  String get complaintIsLate;

  /// No description provided for @problemArrived.
  ///
  /// In ar, this message translates to:
  /// **'وصلت مشكلتك، رقمها {number}'**
  String problemArrived(String number);

  /// No description provided for @problemAnswerBy.
  ///
  /// In ar, this message translates to:
  /// **'نجيبك هنا قبل {when}.'**
  String problemAnswerBy(String when);

  /// No description provided for @discountMade.
  ///
  /// In ar, this message translates to:
  /// **'صار لك خصم {amount}'**
  String discountMade(String amount);

  /// No description provided for @discountMadeWhat.
  ///
  /// In ar, this message translates to:
  /// **'تدفع أقل بهذا المبلغ في رحلتك القادمة. نطبّقه وحدنا، ولا ينتهي.'**
  String get discountMadeWhat;

  /// No description provided for @weClosedIt.
  ///
  /// In ar, this message translates to:
  /// **'أغلقنا الشكوى'**
  String get weClosedIt;

  /// No description provided for @discountUndone.
  ///
  /// In ar, this message translates to:
  /// **'ألغينا خصم {amount}'**
  String discountUndone(String amount);

  /// No description provided for @weAreLate.
  ///
  /// In ar, this message translates to:
  /// **'تأخرنا عليك'**
  String get weAreLate;

  /// No description provided for @weAreLateWhat.
  ///
  /// In ar, this message translates to:
  /// **'وعدناك بجواب قبل {when} ولم نفِ. شكواك الآن عند المالك.'**
  String weAreLateWhat(String when);

  /// No description provided for @weLookAtIt.
  ///
  /// In ar, this message translates to:
  /// **'نراجع شكواك'**
  String get weLookAtIt;

  /// No description provided for @weAnswerBy.
  ///
  /// In ar, this message translates to:
  /// **'نجيبك قبل {when}.'**
  String weAnswerBy(String when);

  /// No description provided for @stepArrived.
  ///
  /// In ar, this message translates to:
  /// **'وصلت شكواك'**
  String get stepArrived;

  /// No description provided for @stepAsked.
  ///
  /// In ar, this message translates to:
  /// **'سألنا الكابتن'**
  String get stepAsked;

  /// No description provided for @stepAnswer.
  ///
  /// In ar, this message translates to:
  /// **'جوابنا'**
  String get stepAnswer;

  /// No description provided for @paidSoMuch.
  ///
  /// In ar, this message translates to:
  /// **'دفعت {amount}'**
  String paidSoMuch(String amount);

  /// No description provided for @notHappenedYet.
  ///
  /// In ar, this message translates to:
  /// **'لم يحدث بعد'**
  String get notHappenedYet;

  /// No description provided for @theyAnswered.
  ///
  /// In ar, this message translates to:
  /// **'أجاب، وقرأنا جوابه'**
  String get theyAnswered;

  /// No description provided for @noAnswerInTime.
  ///
  /// In ar, this message translates to:
  /// **'لم يصلنا جوابه في الوقت'**
  String get noAnswerInTime;

  /// No description provided for @notAsked.
  ///
  /// In ar, this message translates to:
  /// **'لم نحتج إلى سؤاله'**
  String get notAsked;

  /// No description provided for @waitForAnswer.
  ///
  /// In ar, this message translates to:
  /// **'ننتظر جوابه حتى {when}'**
  String waitForAnswer(String when);

  /// No description provided for @weApologise.
  ///
  /// In ar, this message translates to:
  /// **'نعتذر منك.'**
  String get weApologise;

  /// No description provided for @addSomething.
  ///
  /// In ar, this message translates to:
  /// **'أضف شيئًا'**
  String get addSomething;

  /// No description provided for @disagree.
  ///
  /// In ar, this message translates to:
  /// **'لا أوافق على الجواب'**
  String get disagree;

  /// No description provided for @disagreeShort.
  ///
  /// In ar, this message translates to:
  /// **'لا أوافق'**
  String get disagreeShort;

  /// No description provided for @orderWithDiscount.
  ///
  /// In ar, this message translates to:
  /// **'اطلب رحلة بالخصم'**
  String get orderWithDiscount;

  /// No description provided for @askAboutRide.
  ///
  /// In ar, this message translates to:
  /// **'نسألك عن رحلة'**
  String get askAboutRide;

  /// No description provided for @askAboutRideNumber.
  ///
  /// In ar, this message translates to:
  /// **'نسألك عن رحلة {number}'**
  String askAboutRideNumber(String number);

  /// No description provided for @answerBefore.
  ///
  /// In ar, this message translates to:
  /// **'أجب قبل {when}'**
  String answerBefore(String when);

  /// No description provided for @captainWroteUs.
  ///
  /// In ar, this message translates to:
  /// **'كتب لنا الكابتن: {kind}'**
  String captainWroteUs(String kind);

  /// No description provided for @customerSaidPaid.
  ///
  /// In ar, this message translates to:
  /// **'قال الزبون إنه دفع {amount}'**
  String customerSaidPaid(String amount);

  /// No description provided for @hearYouFirst.
  ///
  /// In ar, this message translates to:
  /// **'ماذا حدث؟ نسمع منك قبل أن نقرر أي شيء.'**
  String get hearYouFirst;

  /// No description provided for @inYourWords.
  ///
  /// In ar, this message translates to:
  /// **'اكتب بكلماتك'**
  String get inYourWords;

  /// No description provided for @orInYourWords.
  ///
  /// In ar, this message translates to:
  /// **'أو اكتب بكلماتك'**
  String get orInYourWords;

  /// No description provided for @gotOnly.
  ///
  /// In ar, this message translates to:
  /// **'استلمت {amount} فقط'**
  String gotOnly(String amount);

  /// No description provided for @gotNothing.
  ///
  /// In ar, this message translates to:
  /// **'لم أستلم شيئًا'**
  String get gotNothing;

  /// No description provided for @askedForMore.
  ///
  /// In ar, this message translates to:
  /// **'نعم، طلبت زيادة'**
  String get askedForMore;

  /// No description provided for @chooseOrWrite.
  ///
  /// In ar, this message translates to:
  /// **'اختر جوابًا أو اكتبه'**
  String get chooseOrWrite;

  /// No description provided for @sendMyAnswer.
  ///
  /// In ar, this message translates to:
  /// **'أرسل جوابي'**
  String get sendMyAnswer;

  /// No description provided for @timeToAnswer.
  ///
  /// In ar, this message translates to:
  /// **'أمامك حتى {when}. بعدها نقرر بما عندنا.'**
  String timeToAnswer(String when);

  /// No description provided for @answerArrived.
  ///
  /// In ar, this message translates to:
  /// **'وصل جوابك'**
  String get answerArrived;

  /// No description provided for @answerOfCustomerWhat.
  ///
  /// In ar, this message translates to:
  /// **'شكرًا لك. نكتب لك إن احتجنا إلى شيء آخر.'**
  String get answerOfCustomerWhat;

  /// No description provided for @answerOfCaptainWhat.
  ///
  /// In ar, this message translates to:
  /// **'نقرأ ما قلتماه، ثم نخبرك بالقرار هنا.'**
  String get answerOfCaptainWhat;

  /// No description provided for @answerTooLate.
  ///
  /// In ar, this message translates to:
  /// **'انتهى وقت الجواب، ونقرر بما عندنا. إن كان عندك شيء مهم، اكتب لفريق نوينا.'**
  String get answerTooLate;

  /// No description provided for @decidedBefore.
  ///
  /// In ar, this message translates to:
  /// **'قررنا في هذه الشكوى قبل أن يصل جوابك. إن كان عندك شيء مهم، اكتب لفريق نوينا.'**
  String get decidedBefore;

  /// No description provided for @deductedFromYou.
  ///
  /// In ar, this message translates to:
  /// **'خصمنا {amount} من رصيدك'**
  String deductedFromYou(String amount);

  /// No description provided for @deductedNotice.
  ///
  /// In ar, this message translates to:
  /// **'خصمنا {amount} من رصيدك، وأعدناها إلى زبون.'**
  String deductedNotice(String amount);

  /// No description provided for @readReason.
  ///
  /// In ar, this message translates to:
  /// **'اقرأ السبب'**
  String get readReason;

  /// No description provided for @closedNothing.
  ///
  /// In ar, this message translates to:
  /// **'أُغلقت بلا أي إجراء'**
  String get closedNothing;

  /// No description provided for @closedNothingNotice.
  ///
  /// In ar, this message translates to:
  /// **'أغلقنا شكوى عن رحلة {number} بلا أي إجراء.'**
  String closedNothingNotice(String number);

  /// No description provided for @problemAnswered.
  ///
  /// In ar, this message translates to:
  /// **'وصل جوابنا عن مشكلتك {number}.'**
  String problemAnswered(String number);

  /// No description provided for @returnedAsDiscount.
  ///
  /// In ar, this message translates to:
  /// **'أعدنا الزيادة إلى الزبون خصمًا في رحلته القادمة.'**
  String get returnedAsDiscount;

  /// No description provided for @nothingChanged.
  ///
  /// In ar, this message translates to:
  /// **'لم يتغير شيء في رصيدك ولا في حسابك.'**
  String get nothingChanged;

  /// No description provided for @backToYou.
  ///
  /// In ar, this message translates to:
  /// **'أعدنا {amount} إلى رصيدك'**
  String backToYou(String amount);

  /// No description provided for @hadToPayCash.
  ///
  /// In ar, this message translates to:
  /// **'كان عليه نقدًا'**
  String get hadToPayCash;

  /// No description provided for @customerSaidHePaid.
  ///
  /// In ar, this message translates to:
  /// **'قال الزبون إنه دفع'**
  String get customerSaidHePaid;

  /// No description provided for @weConfirmed.
  ///
  /// In ar, this message translates to:
  /// **'المبلغ الذي أكدناه'**
  String get weConfirmed;

  /// No description provided for @yourAnswer.
  ///
  /// In ar, this message translates to:
  /// **'جوابك'**
  String get yourAnswer;

  /// No description provided for @warningFromTeam.
  ///
  /// In ar, this message translates to:
  /// **'تنبيه من فريق نوينا'**
  String get warningFromTeam;

  /// No description provided for @readBeforeNext.
  ///
  /// In ar, this message translates to:
  /// **'اقرأه قبل رحلتك القادمة'**
  String get readBeforeNext;

  /// No description provided for @warningByAlone.
  ///
  /// In ar, this message translates to:
  /// **'من {name}، {when}.'**
  String warningByAlone(String name, String when);

  /// No description provided for @warningBy.
  ///
  /// In ar, this message translates to:
  /// **'من {name}، {when}، عن رحلة {number}.'**
  String warningBy(String name, String when, String number);

  /// No description provided for @iReadIt.
  ///
  /// In ar, this message translates to:
  /// **'قرأته'**
  String get iReadIt;

  /// No description provided for @forgotInCar.
  ///
  /// In ar, this message translates to:
  /// **'نسيت شيئًا في السيارة'**
  String get forgotInCar;

  /// No description provided for @askCaptainNow.
  ///
  /// In ar, this message translates to:
  /// **'نسأل الكابتن الآن'**
  String get askCaptainNow;

  /// No description provided for @forgotTitle.
  ///
  /// In ar, this message translates to:
  /// **'نسيت شيئًا'**
  String get forgotTitle;

  /// No description provided for @whatForgot.
  ///
  /// In ar, this message translates to:
  /// **'ماذا نسيت؟'**
  String get whatForgot;

  /// No description provided for @forgotExample.
  ///
  /// In ar, this message translates to:
  /// **'حقيبة سوداء، في المقعد الخلفي'**
  String get forgotExample;

  /// No description provided for @questionReaches.
  ///
  /// In ar, this message translates to:
  /// **'يصل سؤالك إلى {name} فورًا، بلا رقمك.'**
  String questionReaches(String name);

  /// No description provided for @writeWhatForgot.
  ///
  /// In ar, this message translates to:
  /// **'اكتب ماذا نسيت'**
  String get writeWhatForgot;

  /// No description provided for @askTheCaptain.
  ///
  /// In ar, this message translates to:
  /// **'اسأل الكابتن'**
  String get askTheCaptain;

  /// No description provided for @lostAsked.
  ///
  /// In ar, this message translates to:
  /// **'سألنا {name} عمّا نسيته'**
  String lostAsked(String name);

  /// No description provided for @lostAskedWhat.
  ///
  /// In ar, this message translates to:
  /// **'نخبرك هنا حين يجيب. إن لم يجب قبل {when}، يتصل به فريقنا.'**
  String lostAskedWhat(String when);

  /// No description provided for @lostFound.
  ///
  /// In ar, this message translates to:
  /// **'وجد {name} ما نسيته'**
  String lostFound(String name);

  /// No description provided for @lostFoundWhat.
  ///
  /// In ar, this message translates to:
  /// **'هو محفوظ عنده. يتصل بك فريق نوينا لترتيب التسليم.'**
  String get lostFoundWhat;

  /// No description provided for @lostNotFound.
  ///
  /// In ar, this message translates to:
  /// **'لم يجد {name} ما نسيته'**
  String lostNotFound(String name);

  /// No description provided for @lostNotFoundWhat.
  ///
  /// In ar, this message translates to:
  /// **'بحث في السيارة ولم يجد شيئًا. إن تذكرت مكانًا آخر، اكتب لنا.'**
  String get lostNotFoundWhat;

  /// No description provided for @lostLate.
  ///
  /// In ar, this message translates to:
  /// **'لم يجب {name} بعد'**
  String lostLate(String name);

  /// No description provided for @lostLateWhat.
  ///
  /// In ar, this message translates to:
  /// **'يتصل به فريقنا الآن، ثم نخبرك.'**
  String get lostLateWhat;

  /// No description provided for @lostReturned.
  ///
  /// In ar, this message translates to:
  /// **'استلمت ما نسيته'**
  String get lostReturned;

  /// No description provided for @lostReturnedWhat.
  ///
  /// In ar, this message translates to:
  /// **'سعدنا بأنه عاد إليك.'**
  String get lostReturnedWhat;

  /// No description provided for @writeToUs.
  ///
  /// In ar, this message translates to:
  /// **'اكتب لنا'**
  String get writeToUs;

  /// No description provided for @quoted.
  ///
  /// In ar, this message translates to:
  /// **'«{words}»'**
  String quoted(String words);

  /// No description provided for @forgotInYourCar.
  ///
  /// In ar, this message translates to:
  /// **'نسي {name} شيئًا في سيارتك'**
  String forgotInYourCar(String name);

  /// No description provided for @forgotRide.
  ///
  /// In ar, this message translates to:
  /// **'رحلة {when} إلى {place}.'**
  String forgotRide(String when, String place);

  /// No description provided for @foundIt.
  ///
  /// In ar, this message translates to:
  /// **'وجدته'**
  String get foundIt;

  /// No description provided for @notFoundIt.
  ///
  /// In ar, this message translates to:
  /// **'لم أجده'**
  String get notFoundIt;

  /// No description provided for @keepItSafe.
  ///
  /// In ar, this message translates to:
  /// **'شكرًا لك. احتفظ به، ويتصل بك فريق نوينا لترتيب التسليم.'**
  String get keepItSafe;

  /// No description provided for @weToldThem.
  ///
  /// In ar, this message translates to:
  /// **'وصل جوابك إلى {name}: لم تجده. إن وجدته لاحقًا، اكتب لفريق نوينا.'**
  String weToldThem(String name);

  /// No description provided for @youReturnedIt.
  ///
  /// In ar, this message translates to:
  /// **'سلّمته إلى {name}. شكرًا لك.'**
  String youReturnedIt(String name);

  /// No description provided for @foundSomething.
  ///
  /// In ar, this message translates to:
  /// **'وجدت غرضًا في السيارة'**
  String get foundSomething;

  /// No description provided for @weBringItBack.
  ///
  /// In ar, this message translates to:
  /// **'نوصله إلى صاحبه'**
  String get weBringItBack;

  /// No description provided for @payInsteadOf.
  ///
  /// In ar, this message translates to:
  /// **'تدفع {cash} بدل {price}'**
  String payInsteadOf(String cash, String price);

  /// No description provided for @payNothing.
  ///
  /// In ar, this message translates to:
  /// **'لا تدفع شيئًا'**
  String get payNothing;

  /// No description provided for @discountOfYours.
  ///
  /// In ar, this message translates to:
  /// **'خصمك {amount} من فريق نوينا.'**
  String discountOfYours(String amount);

  /// No description provided for @discountLeaves.
  ///
  /// In ar, this message translates to:
  /// **'خصمك يكفي هذه الرحلة، ويبقى لك {left} لما بعدها.'**
  String discountLeaves(String left);

  /// No description provided for @discountCovers.
  ///
  /// In ar, this message translates to:
  /// **'خصمك يكفي هذه الرحلة.'**
  String get discountCovers;

  /// No description provided for @discountFromTeam.
  ///
  /// In ar, this message translates to:
  /// **'خصمك من فريق نوينا'**
  String get discountFromTeam;

  /// No description provided for @youPayCash.
  ///
  /// In ar, this message translates to:
  /// **'تدفع نقدًا'**
  String get youPayCash;

  /// No description provided for @discountStillLeft.
  ///
  /// In ar, this message translates to:
  /// **'بقي لك خصم {amount} للرحلة القادمة.'**
  String discountStillLeft(String amount);

  /// No description provided for @discountAllUsed.
  ///
  /// In ar, this message translates to:
  /// **'استعملت خصمك كله.'**
  String get discountAllUsed;

  /// No description provided for @yourDiscountIs.
  ///
  /// In ar, this message translates to:
  /// **'خصمك {amount}'**
  String yourDiscountIs(String amount);

  /// No description provided for @yourDiscountWhat.
  ///
  /// In ar, this message translates to:
  /// **'نطبّقه وحدنا على رحلتك القادمة. لا يصير نقدًا ولا ينتقل إلى غيرك.'**
  String get yourDiscountWhat;

  /// No description provided for @youTakeCash.
  ///
  /// In ar, this message translates to:
  /// **'تستلم نقدًا'**
  String get youTakeCash;

  /// No description provided for @weAddToBalance.
  ///
  /// In ar, this message translates to:
  /// **'نضيف إلى رصيدك'**
  String get weAddToBalance;

  /// No description provided for @takeNoCash.
  ///
  /// In ar, this message translates to:
  /// **'لا تأخذ نقدًا من {name}'**
  String takeNoCash(String name);

  /// No description provided for @discountToBalance.
  ///
  /// In ar, this message translates to:
  /// **'خصم الزبون، إلى رصيدك'**
  String get discountToBalance;

  /// No description provided for @commissionOfWhole.
  ///
  /// In ar, this message translates to:
  /// **'عمولتنا من السعر كله'**
  String get commissionOfWhole;

  /// No description provided for @doneWithoutCash.
  ///
  /// In ar, this message translates to:
  /// **'انتهت، لا نقد فيها'**
  String get doneWithoutCash;

  /// No description provided for @addedToBalance.
  ///
  /// In ar, this message translates to:
  /// **'أضفنا إلى رصيدك'**
  String get addedToBalance;

  /// No description provided for @lineOfDiscount.
  ///
  /// In ar, this message translates to:
  /// **'خصم زبون أضفناه لك'**
  String get lineOfDiscount;

  /// No description provided for @lineOfRefund.
  ///
  /// In ar, this message translates to:
  /// **'أعدناه إلى زبون'**
  String get lineOfRefund;

  /// No description provided for @lineOfRefundBack.
  ///
  /// In ar, this message translates to:
  /// **'أعدناه إليك'**
  String get lineOfRefundBack;

  /// No description provided for @lineAboutRide.
  ///
  /// In ar, this message translates to:
  /// **'رحلة {number}'**
  String lineAboutRide(String number);

  /// No description provided for @lineAboutComplaint.
  ///
  /// In ar, this message translates to:
  /// **'شكوى {number}، رحلة {ride}'**
  String lineAboutComplaint(String number, String ride);

  /// No description provided for @openTheComplaint.
  ///
  /// In ar, this message translates to:
  /// **'افتح الشكوى'**
  String get openTheComplaint;

  /// No description provided for @discountsOfCustomers.
  ///
  /// In ar, this message translates to:
  /// **'خصومات زبائن أضفناها لك'**
  String get discountsOfCustomers;

  /// No description provided for @cashShouldBe.
  ///
  /// In ar, this message translates to:
  /// **'المطلوب نقدًا {amount}'**
  String cashShouldBe(String amount);

  /// No description provided for @otherThanCash.
  ///
  /// In ar, this message translates to:
  /// **'كتب الكابتن مبلغًا غير الذي كان عليك نقدًا.'**
  String get otherThanCash;

  /// No description provided for @withoutCash.
  ///
  /// In ar, this message translates to:
  /// **'مع {name}، لا تأخذ نقدًا'**
  String withoutCash(String name);

  /// No description provided for @tomorrow.
  ///
  /// In ar, this message translates to:
  /// **'غد'**
  String get tomorrow;

  /// No description provided for @whatHappenedThere.
  ///
  /// In ar, this message translates to:
  /// **'ماذا حدث؟'**
  String get whatHappenedThere;

  /// No description provided for @howMuchPaidCaptain.
  ///
  /// In ar, this message translates to:
  /// **'كم دفعت للكابتن؟'**
  String get howMuchPaidCaptain;

  /// No description provided for @receivedInCash.
  ///
  /// In ar, this message translates to:
  /// **'استلمت نقدًا'**
  String get receivedInCash;

  /// No description provided for @wordsStayHere.
  ///
  /// In ar, this message translates to:
  /// **'ما كتبته محفوظ على هذا الهاتف. أرسله حين تعود الشبكة.'**
  String get wordsStayHere;

  /// No description provided for @stepAskedCustomer.
  ///
  /// In ar, this message translates to:
  /// **'سألنا الزبون'**
  String get stepAskedCustomer;

  /// No description provided for @caseNotHere.
  ///
  /// In ar, this message translates to:
  /// **'لم تصل هذه الصفحة إلى هاتفك بعد.'**
  String get caseNotHere;

  /// No description provided for @problemOfYours.
  ///
  /// In ar, this message translates to:
  /// **'مشكلتك {number}'**
  String problemOfYours(String number);

  /// No description provided for @stepProblemArrived.
  ///
  /// In ar, this message translates to:
  /// **'وصلت مشكلتك'**
  String get stepProblemArrived;

  /// No description provided for @weLookAtProblem.
  ///
  /// In ar, this message translates to:
  /// **'نراجع مشكلتك'**
  String get weLookAtProblem;

  /// No description provided for @untilHour.
  ///
  /// In ar, this message translates to:
  /// **'إلى'**
  String get untilHour;

  /// No description provided for @customerWroteUs.
  ///
  /// In ar, this message translates to:
  /// **'كتب لنا الزبون: {kind}'**
  String customerWroteUs(String kind);

  /// No description provided for @nothingWasDueSoWrite.
  ///
  /// In ar, this message translates to:
  /// **'لم يكن عليك أن تدفع شيئًا. اكتب المبلغ الذي دفعته، أو ارجع واختر مشكلة أخرى.'**
  String get nothingWasDueSoWrite;

  /// No description provided for @shownAsKept.
  ///
  /// In ar, this message translates to:
  /// **'هذا آخر ما وصل إلى هاتفك.'**
  String get shownAsKept;

  /// No description provided for @keepChat.
  ///
  /// In ar, this message translates to:
  /// **'محادثتك مع الكابتن'**
  String get keepChat;

  /// No description provided for @keepChatFor.
  ///
  /// In ar, this message translates to:
  /// **'30 يومًا، ثم تُمحى'**
  String get keepChatFor;

  /// No description provided for @priceLessDiscount.
  ///
  /// In ar, this message translates to:
  /// **'السعر {price}، وخصمك منه {discount}'**
  String priceLessDiscount(String price, String discount);

  /// No description provided for @complaintWord.
  ///
  /// In ar, this message translates to:
  /// **'الشكوى'**
  String get complaintWord;

  /// No description provided for @restOfCash.
  ///
  /// In ar, this message translates to:
  /// **'بقي {amount} من المطلوب نقدًا.'**
  String restOfCash(String amount);

  /// No description provided for @complaintAnsweredNotice.
  ///
  /// In ar, this message translates to:
  /// **'وصل جوابنا عن شكواك {number}.'**
  String complaintAnsweredNotice(String number);

  /// No description provided for @deleteAccount.
  ///
  /// In ar, this message translates to:
  /// **'احذف حسابي'**
  String get deleteAccount;

  /// No description provided for @deleteAccountQuestion.
  ///
  /// In ar, this message translates to:
  /// **'تحذف حسابك؟'**
  String get deleteAccountQuestion;

  /// No description provided for @cannotDeleteNow.
  ///
  /// In ar, this message translates to:
  /// **'لا يمكن الحذف الآن'**
  String get cannotDeleteNow;

  /// No description provided for @weReturnFirst.
  ///
  /// In ar, this message translates to:
  /// **'نعيد إليك {amount} أولًا'**
  String weReturnFirst(String amount);

  /// No description provided for @fetchItFirst.
  ///
  /// In ar, this message translates to:
  /// **'تعال إلى مكتبنا وخذها نقدًا، وأكّد على هاتفك أنك استلمتها. ثم ارجع إلى هنا واحذف حسابك.'**
  String get fetchItFirst;

  /// No description provided for @balanceOnly.
  ///
  /// In ar, this message translates to:
  /// **'رصيدك'**
  String get balanceOnly;

  /// No description provided for @comesBackInCash.
  ///
  /// In ar, this message translates to:
  /// **'يعود إليك نقدًا'**
  String get comesBackInCash;

  /// No description provided for @giftsNoCash.
  ///
  /// In ar, this message translates to:
  /// **'هدايا نوينا، لا تصير نقدًا'**
  String get giftsNoCash;

  /// No description provided for @tooSmallForCash.
  ///
  /// In ar, this message translates to:
  /// **'أقل من 10 ليرات، لا نردّه نقدًا'**
  String get tooSmallForCash;

  /// No description provided for @officeHours.
  ///
  /// In ar, this message translates to:
  /// **'الدوام'**
  String get officeHours;

  /// No description provided for @iWillComeBy.
  ///
  /// In ar, this message translates to:
  /// **'فهمت، سأمرّ على المكتب'**
  String get iWillComeBy;

  /// No description provided for @rideStillOn.
  ///
  /// In ar, this message translates to:
  /// **'رحلتك ما زالت جارية. احذف حسابك بعد أن تصل.'**
  String get rideStillOn;

  /// No description provided for @rideStillOnCaptain.
  ///
  /// In ar, this message translates to:
  /// **'رحلتك ما زالت جارية. احذف حسابك بعد أن تنتهي.'**
  String get rideStillOnCaptain;

  /// No description provided for @openTheRide.
  ///
  /// In ar, this message translates to:
  /// **'افتح الرحلة'**
  String get openTheRide;

  /// No description provided for @alarmStillOpen.
  ///
  /// In ar, this message translates to:
  /// **'طلبك للمساعدة ما زال مفتوحًا. أنهه أولًا، ثم احذف حسابك.'**
  String get alarmStillOpen;

  /// No description provided for @amountWaits.
  ///
  /// In ar, this message translates to:
  /// **'عندك مبلغ ينتظر التأكيد. أجب عنه أولًا.'**
  String get amountWaits;

  /// No description provided for @openTheAmount.
  ///
  /// In ar, this message translates to:
  /// **'افتح المبلغ'**
  String get openTheAmount;

  /// No description provided for @amountUnderReview.
  ///
  /// In ar, this message translates to:
  /// **'نراجع الآن مبلغًا يخصّ حسابك. جرّب بعد أن يصلك جوابنا.'**
  String get amountUnderReview;

  /// No description provided for @lastRideRecent.
  ///
  /// In ar, this message translates to:
  /// **'كانت آخر رحلة لك {day}، وقد يكتب لنا زبون عنها خلال {days, plural, =1{يوم واحد} =2{يومين} few{{days} أيام} many{{days} يومًا} other{{days} يوم}}. تستطيع الحذف ابتداءً من {until}.'**
  String lastRideRecent(String day, int days, String until);

  /// No description provided for @somethingToFinish.
  ///
  /// In ar, this message translates to:
  /// **'ننهي الآن أمرًا يخصّ رحلتك الأخيرة. جرّب بعد قليل.'**
  String get somethingToFinish;

  /// No description provided for @somethingToFinishUntil.
  ///
  /// In ar, this message translates to:
  /// **'ننهي الآن أمرًا يخصّ رحلتك الأخيرة. تستطيع الحذف ابتداءً من {until}.'**
  String somethingToFinishUntil(String until);

  /// No description provided for @ownComplaintOpen.
  ///
  /// In ar, this message translates to:
  /// **'شكواك {number} مفتوحة، ونحتاج إليك حتى نجيب.'**
  String ownComplaintOpen(String number);

  /// No description provided for @complaintOnRide.
  ///
  /// In ar, this message translates to:
  /// **'على رحلتك {number} شكوى مفتوحة.'**
  String complaintOnRide(String number);

  /// No description provided for @weAnswerBefore.
  ///
  /// In ar, this message translates to:
  /// **'نجيب عنها قبل {when}.'**
  String weAnswerBefore(String when);

  /// No description provided for @weAnswerYouBefore.
  ///
  /// In ar, this message translates to:
  /// **'نجيبك قبل {when}.'**
  String weAnswerYouBefore(String when);

  /// No description provided for @weDecideBefore.
  ///
  /// In ar, this message translates to:
  /// **'ننتظر جوابك، ثم نقرر قبل {when}.'**
  String weDecideBefore(String when);

  /// No description provided for @weDecideAfterYou.
  ///
  /// In ar, this message translates to:
  /// **'ننتظر جوابك، ثم نقرر.'**
  String get weDecideAfterYou;

  /// No description provided for @weAnswerSoon.
  ///
  /// In ar, this message translates to:
  /// **'نجيب عنها في أقرب وقت.'**
  String get weAnswerSoon;

  /// No description provided for @thenAfter.
  ///
  /// In ar, this message translates to:
  /// **'وتستطيع الحذف ابتداءً من {when}، إن أُغلقت.'**
  String thenAfter(String when);

  /// No description provided for @answerTheComplaint.
  ///
  /// In ar, this message translates to:
  /// **'أجب عنها'**
  String get answerTheComplaint;

  /// No description provided for @deleteWhat.
  ///
  /// In ar, this message translates to:
  /// **'نحذف اسمك ورقمك وصورتك وأماكنك نهائيًا، ولا نستطيع إعادتها. نحتفظ بوصولات الرحلات بلا اسمك، لأن الكابتن يحتاجها.'**
  String get deleteWhat;

  /// No description provided for @deleteWhatCaptain.
  ///
  /// In ar, this message translates to:
  /// **'تتوقف عن العمل معنا، ونحذف اسمك ورقمك ووثائقك وصور سيارتك نهائيًا. نحتفظ بسجل الرحلات والحساب بلا اسمك.'**
  String get deleteWhatCaptain;

  /// No description provided for @onlyThisApp.
  ///
  /// In ar, this message translates to:
  /// **'يُحذف حسابك في هذا التطبيق فقط. إن كنت كابتن أيضًا، يبقى حسابك هناك.'**
  String get onlyThisApp;

  /// No description provided for @onlyThisAppCaptain.
  ///
  /// In ar, this message translates to:
  /// **'يُحذف حسابك في هذا التطبيق فقط. إن كنت زبونًا أيضًا، يبقى حسابك هناك.'**
  String get onlyThisAppCaptain;

  /// No description provided for @discountIsLost.
  ///
  /// In ar, this message translates to:
  /// **'عندك خصم {amount}. يضيع مع الحساب.'**
  String discountIsLost(String amount);

  /// No description provided for @giftsAreLost.
  ///
  /// In ar, this message translates to:
  /// **'عندك من هدايا نوينا {amount}. تضيع مع الحساب.'**
  String giftsAreLost(String amount);

  /// No description provided for @restIsLost.
  ///
  /// In ar, this message translates to:
  /// **'يبقى لك {amount} من نقودك. نردّ النقود بالعشرات فقط، فتضيع مع الحساب.'**
  String restIsLost(String amount);

  /// No description provided for @debtStays.
  ///
  /// In ar, this message translates to:
  /// **'عليك {amount} لنوينا. ادفعها عند أي وكيل. وإن حذفت قبلها، تبقى مسجلة عندنا بلا اسمك.'**
  String debtStays(String amount);

  /// No description provided for @suspensionStays.
  ///
  /// In ar, this message translates to:
  /// **'حسابك موقوف. نحفظ علامة لا تُقرأ من رقمك لمدة سنة، فيبقى موقوفًا إن عدت به.'**
  String get suspensionStays;

  /// No description provided for @suspensionStaysCaptain.
  ///
  /// In ar, this message translates to:
  /// **'حسابك موقوف. نحفظ علامة لا تُقرأ من رقمك لمدة سنة، ويرى فريقنا السبب إن عدت به.'**
  String get suspensionStaysCaptain;

  /// No description provided for @deletionUnsureTitle.
  ///
  /// In ar, this message translates to:
  /// **'لا نعرف هل حُذف حسابك'**
  String get deletionUnsureTitle;

  /// No description provided for @deletionUnsure.
  ///
  /// In ar, this message translates to:
  /// **'انقطع الاتصال قبل أن يصل الجواب إلى هاتفك. ربما حُذف حسابك. حين يعود الإنترنت، اضغط «احذف حسابي» مرة أخرى لتتأكد.'**
  String get deletionUnsure;

  /// No description provided for @keepAccount.
  ///
  /// In ar, this message translates to:
  /// **'لا، أبقِه'**
  String get keepAccount;

  /// No description provided for @accountGone.
  ///
  /// In ar, this message translates to:
  /// **'حُذف حسابك'**
  String get accountGone;

  /// No description provided for @goneCustomer.
  ///
  /// In ar, this message translates to:
  /// **'محونا اسمك ورقمك وصورتك وأماكنك. إن عدت يومًا، تبدأ حسابًا جديدًا.'**
  String get goneCustomer;

  /// No description provided for @goneSuspended.
  ///
  /// In ar, this message translates to:
  /// **'محونا اسمك ورقمك وصورتك وأماكنك. وبقي الإيقاف سنة على هذا الرقم.'**
  String get goneSuspended;

  /// No description provided for @goneCaptain.
  ///
  /// In ar, this message translates to:
  /// **'محونا اسمك ورقمك ووثائقك. شكرًا لكل رحلة معنا.'**
  String get goneCaptain;

  /// No description provided for @weSuspendedYou.
  ///
  /// In ar, this message translates to:
  /// **'أوقفنا حسابك'**
  String get weSuspendedYou;

  /// No description provided for @weSuspendedYouWhat.
  ///
  /// In ar, this message translates to:
  /// **'لا تستطيع طلب رحلة الآن. زر الطوارئ يبقى معك دائمًا.'**
  String get weSuspendedYouWhat;

  /// No description provided for @reasonOfTeam.
  ///
  /// In ar, this message translates to:
  /// **'السبب، كما كتبه فريق نوينا'**
  String get reasonOfTeam;

  /// No description provided for @howItComesBack.
  ///
  /// In ar, this message translates to:
  /// **'ليعود حسابك، اتصل بنا أو اكتب لنا، ونتفق على ما بقي. وإن رأيت خطأ، قل لنا.'**
  String get howItComesBack;

  /// No description provided for @cannotOrderSuspended.
  ///
  /// In ar, this message translates to:
  /// **'أوقفنا حسابك. اتصل بنا أو اكتب لنا لتعرف السبب.'**
  String get cannotOrderSuspended;

  /// No description provided for @keepComplaint.
  ///
  /// In ar, this message translates to:
  /// **'إن كانت لها شكوى'**
  String get keepComplaint;

  /// No description provided for @keepComplaintFor.
  ///
  /// In ar, this message translates to:
  /// **'90 يومًا بعد إغلاقها'**
  String get keepComplaintFor;

  /// No description provided for @keepCalls.
  ///
  /// In ar, this message translates to:
  /// **'المكالمات'**
  String get keepCalls;

  /// No description provided for @keepCallsFor.
  ///
  /// In ar, this message translates to:
  /// **'لا نسجّلها أبدًا'**
  String get keepCallsFor;

  /// No description provided for @keepPhone.
  ///
  /// In ar, this message translates to:
  /// **'جهازك'**
  String get keepPhone;

  /// No description provided for @keepPhoneFor.
  ///
  /// In ar, this message translates to:
  /// **'نعرف إن دخلت منه حسابات كثيرة'**
  String get keepPhoneFor;

  /// No description provided for @keepCode.
  ///
  /// In ar, this message translates to:
  /// **'رمز الدخول ورقمك معه'**
  String get keepCode;

  /// No description provided for @keepCodeFor.
  ///
  /// In ar, this message translates to:
  /// **'يومان، ثم يُمحيان'**
  String get keepCodeFor;

  /// No description provided for @keepAfter.
  ///
  /// In ar, this message translates to:
  /// **'بعد حذف الحساب'**
  String get keepAfter;

  /// No description provided for @keepAfterFor.
  ///
  /// In ar, this message translates to:
  /// **'الرحلات بلا اسمك'**
  String get keepAfterFor;

  /// No description provided for @keepAfterSuspended.
  ///
  /// In ar, this message translates to:
  /// **'إن حذفت حسابًا موقوفًا'**
  String get keepAfterSuspended;

  /// No description provided for @keepAfterSuspendedFor.
  ///
  /// In ar, this message translates to:
  /// **'يبقى رقمك موقوفًا سنة'**
  String get keepAfterSuspendedFor;

  /// No description provided for @agreeAgain.
  ///
  /// In ar, this message translates to:
  /// **'نحتاج موافقتك من جديد'**
  String get agreeAgain;

  /// No description provided for @agreeAgainWhat.
  ///
  /// In ar, this message translates to:
  /// **'أضفنا كم يومًا نحفظ محادثاتك وشكاواك، وماذا يبقى عندنا إن حذفت حسابك. اقرأ، ثم اضغط «أوافق». وإن ضغطت «لاحقًا»، نسألك حين تفتح التطبيق مرة أخرى.'**
  String get agreeAgainWhat;

  /// No description provided for @iAgree.
  ///
  /// In ar, this message translates to:
  /// **'أوافق'**
  String get iAgree;

  /// No description provided for @askMeLater.
  ///
  /// In ar, this message translates to:
  /// **'لاحقًا'**
  String get askMeLater;

  /// No description provided for @callThem.
  ///
  /// In ar, this message translates to:
  /// **'اتصل'**
  String get callThem;

  /// No description provided for @callAgain.
  ///
  /// In ar, this message translates to:
  /// **'أعد الاتصال'**
  String get callAgain;

  /// No description provided for @callOverNawaina.
  ///
  /// In ar, this message translates to:
  /// **'مكالمة عبر نوينا'**
  String get callOverNawaina;

  /// No description provided for @captainCalls.
  ///
  /// In ar, this message translates to:
  /// **'مكالمة واردة من الكابتن'**
  String get captainCalls;

  /// No description provided for @customerCalls.
  ///
  /// In ar, this message translates to:
  /// **'مكالمة واردة من الزبون'**
  String get customerCalls;

  /// No description provided for @callEnded.
  ///
  /// In ar, this message translates to:
  /// **'انتهت المكالمة'**
  String get callEnded;

  /// No description provided for @callFailed.
  ///
  /// In ar, this message translates to:
  /// **'لم تتم المكالمة'**
  String get callFailed;

  /// No description provided for @callWith.
  ///
  /// In ar, this message translates to:
  /// **'مكالمة، {name}'**
  String callWith(String name);

  /// No description provided for @callGoesOut.
  ///
  /// In ar, this message translates to:
  /// **'جارٍ الاتصال…'**
  String get callGoesOut;

  /// No description provided for @callRingsThere.
  ///
  /// In ar, this message translates to:
  /// **'يرن الآن…'**
  String get callRingsThere;

  /// No description provided for @callVoiceComes.
  ///
  /// In ar, this message translates to:
  /// **'جارٍ توصيل الصوت…'**
  String get callVoiceComes;

  /// No description provided for @callEndedByOrdinary.
  ///
  /// In ar, this message translates to:
  /// **'وردت مكالمة هاتفية عادية.'**
  String get callEndedByOrdinary;

  /// No description provided for @callWeak.
  ///
  /// In ar, this message translates to:
  /// **'الاتصال ضعيف'**
  String get callWeak;

  /// No description provided for @callConnectsAgain.
  ///
  /// In ar, this message translates to:
  /// **'جارٍ إعادة الاتصال…'**
  String get callConnectsAgain;

  /// No description provided for @callNoAnswer.
  ///
  /// In ar, this message translates to:
  /// **'لا يوجد رد'**
  String get callNoAnswer;

  /// No description provided for @callNoAnswerWhat.
  ///
  /// In ar, this message translates to:
  /// **'أعد الاتصال بعد قليل أو أرسل رسالة.'**
  String get callNoAnswerWhat;

  /// No description provided for @callNotReached.
  ///
  /// In ar, this message translates to:
  /// **'تعذّر الوصول إلى {name}'**
  String callNotReached(String name);

  /// No description provided for @callNotReachedWhat.
  ///
  /// In ar, this message translates to:
  /// **'قد يكون الهاتف بلا إنترنت أو التطبيق مغلقًا. اترك رسالة، وستظهر عند فتح التطبيق.'**
  String get callNotReachedWhat;

  /// No description provided for @callCut.
  ///
  /// In ar, this message translates to:
  /// **'انقطع الاتصال'**
  String get callCut;

  /// No description provided for @callCutWhat.
  ///
  /// In ar, this message translates to:
  /// **'تعذّرت إعادة الاتصال. تحقق من الإنترنت ثم أعد المحاولة.'**
  String get callCutWhat;

  /// No description provided for @callMeetsAt.
  ///
  /// In ar, this message translates to:
  /// **'نقطة الالتقاء: {place}'**
  String callMeetsAt(String place);

  /// No description provided for @callHidesFromCaptain.
  ///
  /// In ar, this message translates to:
  /// **'لا يظهر رقمك للكابتن.'**
  String get callHidesFromCaptain;

  /// No description provided for @callHidesFromCustomer.
  ///
  /// In ar, this message translates to:
  /// **'لا يظهر رقمك للزبون.'**
  String get callHidesFromCustomer;

  /// No description provided for @teamPassesOn.
  ///
  /// In ar, this message translates to:
  /// **'يوصل فريق نوينا رسالتك إلى {name}.'**
  String teamPassesOn(String name);

  /// No description provided for @writeInstead.
  ///
  /// In ar, this message translates to:
  /// **'أرسل رسالة'**
  String get writeInstead;

  /// No description provided for @closeCall.
  ///
  /// In ar, this message translates to:
  /// **'إغلاق'**
  String get closeCall;

  /// No description provided for @muteVoice.
  ///
  /// In ar, this message translates to:
  /// **'كتم الصوت'**
  String get muteVoice;

  /// No description provided for @loudspeaker.
  ///
  /// In ar, this message translates to:
  /// **'مكبر الصوت'**
  String get loudspeaker;

  /// No description provided for @endCall.
  ///
  /// In ar, this message translates to:
  /// **'إنهاء'**
  String get endCall;

  /// No description provided for @refuseCall.
  ///
  /// In ar, this message translates to:
  /// **'رفض'**
  String get refuseCall;

  /// No description provided for @messageInstead.
  ///
  /// In ar, this message translates to:
  /// **'رسالة'**
  String get messageInstead;

  /// No description provided for @takeCall.
  ///
  /// In ar, this message translates to:
  /// **'رد'**
  String get takeCall;

  /// No description provided for @noNetCall.
  ///
  /// In ar, this message translates to:
  /// **'لا يوجد اتصال بالإنترنت'**
  String get noNetCall;

  /// No description provided for @noNetCallWhat.
  ///
  /// In ar, this message translates to:
  /// **'تحتاج مكالمات نوينا إلى الإنترنت. اتصل بفريق نوينا مكالمة عادية، ويوصل رسالتك إلى {name}.'**
  String noNetCallWhat(String name);

  /// No description provided for @noNetCallNoPhone.
  ///
  /// In ar, this message translates to:
  /// **'تحتاج مكالمات نوينا إلى الإنترنت. أعد المحاولة حين يعود الاتصال.'**
  String get noNetCallNoPhone;

  /// No description provided for @notNow.
  ///
  /// In ar, this message translates to:
  /// **'ليس الآن'**
  String get notNow;

  /// No description provided for @allowMicrophone.
  ///
  /// In ar, this message translates to:
  /// **'اسمح باستخدام الميكروفون'**
  String get allowMicrophone;

  /// No description provided for @allowMicrophoneWhat.
  ///
  /// In ar, this message translates to:
  /// **'لن يصل صوتك في المكالمة قبل أن تسمح لنوينا باستخدام الميكروفون. فعّله من إعدادات الهاتف.'**
  String get allowMicrophoneWhat;

  /// No description provided for @callsNotRecorded.
  ///
  /// In ar, this message translates to:
  /// **'لا نسجّل المكالمات. نحفظ وقتها ومدتها فقط.'**
  String get callsNotRecorded;

  /// No description provided for @missedCall.
  ///
  /// In ar, this message translates to:
  /// **'مكالمة فائتة من {name}، {time}.'**
  String missedCall(String name, String time);

  /// No description provided for @waitingWord.
  ///
  /// In ar, this message translates to:
  /// **'الانتظار'**
  String get waitingWord;

  /// No description provided for @penaltyForCaptains.
  ///
  /// In ar, this message translates to:
  /// **'{count, plural, =1{تعويض لكابتن سابق} =2{تعويضان لكباتن} few{{count} تعويضات لكباتن} many{{count} تعويضًا لكباتن} other{{count} تعويض لكباتن}}'**
  String penaltyForCaptains(int count);

  /// No description provided for @priceNow.
  ///
  /// In ar, this message translates to:
  /// **'السعر الآن'**
  String get priceNow;

  /// No description provided for @dueForRide.
  ///
  /// In ar, this message translates to:
  /// **'{price} للرحلة'**
  String dueForRide(String price);

  /// No description provided for @dueWholeCar.
  ///
  /// In ar, this message translates to:
  /// **'للسيارة كلها'**
  String get dueWholeCar;

  /// No description provided for @dueWholeCarFurther.
  ///
  /// In ar, this message translates to:
  /// **'للسيارة كلها: {price} إلى {point}، و{further} لـ {far} أبعد'**
  String dueWholeCarFurther(String price, String point, String further, String far);

  /// No description provided for @dueWholeCarFurtherBack.
  ///
  /// In ar, this message translates to:
  /// **'للسيارة كلها: {price} من {point}، و{further} لـ {far} أبعد'**
  String dueWholeCarFurtherBack(String price, String point, String further, String far);

  /// No description provided for @duePenalty.
  ///
  /// In ar, this message translates to:
  /// **'، و{amount} {count, plural, =1{تعويض لكابتن سابق} =2{عن تعويضين لكباتن} few{عن {count} تعويضات لكباتن} many{عن {count} تعويضًا لكباتن} other{عن {count} تعويض لكباتن}}'**
  String duePenalty(String amount, int count);

  /// No description provided for @dueDiscount.
  ///
  /// In ar, this message translates to:
  /// **'، ناقص خصمك {amount}'**
  String dueDiscount(String amount);

  /// No description provided for @whenDearer.
  ///
  /// In ar, this message translates to:
  /// **'متى يزيد السعر؟'**
  String get whenDearer;

  /// No description provided for @ruleWaits.
  ///
  /// In ar, this message translates to:
  /// **'إن انتظرك الكابتن'**
  String get ruleWaits;

  /// No description provided for @ruleWaitsWhat.
  ///
  /// In ar, this message translates to:
  /// **'{minutes} مجانًا، ثم {amount} كل دقيقتين. لا يزيد الانتظار عن {most}.'**
  String ruleWaitsWhat(String minutes, String amount, String most);

  /// No description provided for @ruleWaitsEach.
  ///
  /// In ar, this message translates to:
  /// **'{minutes} مجانًا، ثم {amount} كل دقيقة. لا يزيد الانتظار عن {most}.'**
  String ruleWaitsEach(String minutes, String amount, String most);

  /// No description provided for @ruleCancels.
  ///
  /// In ar, this message translates to:
  /// **'إن ألغيت متأخرًا'**
  String get ruleCancels;

  /// No description provided for @ruleCancelsWhat.
  ///
  /// In ar, this message translates to:
  /// **'الإلغاء مجاني خلال {minutes} بعد القبول. بعدها تدفع {amount} للكابتن، إلا إن تأخر عن موعده أو لم يقترب منك.'**
  String ruleCancelsWhat(String minutes, String amount);

  /// No description provided for @ruleCancelsAtOnce.
  ///
  /// In ar, this message translates to:
  /// **'الإلغاء بعد القبول يكلّفك {amount} للكابتن، إلا إن تأخر عن موعده أو لم يقترب منك.'**
  String ruleCancelsAtOnce(String amount);

  /// No description provided for @ruleNobody.
  ///
  /// In ar, this message translates to:
  /// **'إن لم يجدك الكابتن'**
  String get ruleNobody;

  /// No description provided for @ruleNobodyWhat.
  ///
  /// In ar, this message translates to:
  /// **'بعد {minutes} يستطيع أن يذهب، وتدفع له {amount}.'**
  String ruleNobodyWhat(String minutes, String amount);

  /// No description provided for @ruleDestination.
  ///
  /// In ar, this message translates to:
  /// **'إن غيّرت الوجهة'**
  String get ruleDestination;

  /// No description provided for @ruleDestinationWhat.
  ///
  /// In ar, this message translates to:
  /// **'ترى السعر الجديد قبل أن توافق.'**
  String get ruleDestinationWhat;

  /// No description provided for @ruleDestinationRoad.
  ///
  /// In ar, this message translates to:
  /// **'ترى السعر الجديد قبل أن توافق، ولا ينقص السعر على هذا الطريق.'**
  String get ruleDestinationRoad;

  /// No description provided for @ruleGetsOut.
  ///
  /// In ar, this message translates to:
  /// **'إن نزلت قبل وجهتك'**
  String get ruleGetsOut;

  /// No description provided for @ruleGetsOutShort.
  ///
  /// In ar, this message translates to:
  /// **'إن نزلت قبل وجهتك: داخل {city} تدفع السعر كاملًا، وعلى الطريق {part}.'**
  String ruleGetsOutShort(String city, String part);

  /// No description provided for @readRuleGetsOut.
  ///
  /// In ar, this message translates to:
  /// **'السعر إن نزلت قبل الوجهة'**
  String get readRuleGetsOut;

  /// No description provided for @ruleGetsOutRoad.
  ///
  /// In ar, this message translates to:
  /// **'على الطريق: {part}.'**
  String ruleGetsOutRoad(String part);

  /// No description provided for @ruleGetsOutIn.
  ///
  /// In ar, this message translates to:
  /// **'داخل {city}: السعر كاملًا.'**
  String ruleGetsOutIn(String city);

  /// No description provided for @ruleGetsOutEarly.
  ///
  /// In ar, this message translates to:
  /// **'قبل الخروج من {city}: {amount}، أو سعر الطريق المقطوع إن كان أكثر.'**
  String ruleGetsOutEarly(String city, String amount);

  /// No description provided for @ruleGetsOutBroken.
  ///
  /// In ar, this message translates to:
  /// **'إن تعطلت السيارة لا تدفع شيئًا.'**
  String get ruleGetsOutBroken;

  /// No description provided for @partAndHalf.
  ///
  /// In ar, this message translates to:
  /// **'سعر الطريق المقطوع ونصف سعر الطريق الباقي'**
  String get partAndHalf;

  /// No description provided for @partAndPercent.
  ///
  /// In ar, this message translates to:
  /// **'سعر الطريق المقطوع و{percent}% من سعر الطريق الباقي'**
  String partAndPercent(String percent);

  /// No description provided for @partOnly.
  ///
  /// In ar, this message translates to:
  /// **'سعر الطريق المقطوع'**
  String get partOnly;

  /// No description provided for @cityAzaz.
  ///
  /// In ar, this message translates to:
  /// **'أعزاز'**
  String get cityAzaz;

  /// No description provided for @cityAleppo.
  ///
  /// In ar, this message translates to:
  /// **'حلب'**
  String get cityAleppo;

  /// No description provided for @sameRoadPrice.
  ///
  /// In ar, this message translates to:
  /// **'السعر نفسه. على هذا الطريق لا ينقص السعر بتغيير الوجهة.'**
  String get sameRoadPrice;

  /// No description provided for @insteadOfRoad.
  ///
  /// In ar, this message translates to:
  /// **'بدل {amount}.'**
  String insteadOfRoad(String amount);

  /// No description provided for @wantsOutRoad.
  ///
  /// In ar, this message translates to:
  /// **'نسأل الزبون إن كان هذا صحيحًا.'**
  String get wantsOutRoad;

  /// No description provided for @gotOutOnTheRoad.
  ///
  /// In ar, this message translates to:
  /// **'نزل الزبون قبل الوجهة.'**
  String get gotOutOnTheRoad;

  /// No description provided for @ruleNever.
  ///
  /// In ar, this message translates to:
  /// **'الزحام والطريق لا يغيّران السعر أبدًا.'**
  String get ruleNever;

  /// No description provided for @ruleNeverRoad.
  ///
  /// In ar, this message translates to:
  /// **'لا يتغيّر السعر بسبب الزحام أو طريق أطول.'**
  String get ruleNeverRoad;

  /// No description provided for @freeLeft.
  ///
  /// In ar, this message translates to:
  /// **'بقي انتظار مجاني'**
  String get freeLeft;

  /// No description provided for @freeOver.
  ///
  /// In ar, this message translates to:
  /// **'انتهى الانتظار المجاني'**
  String get freeOver;

  /// No description provided for @waitingAtTop.
  ///
  /// In ar, this message translates to:
  /// **'وصل الانتظار إلى أعلاه'**
  String get waitingAtTop;

  /// No description provided for @dearerByWaiting.
  ///
  /// In ar, this message translates to:
  /// **'زاد بسبب الانتظار'**
  String get dearerByWaiting;

  /// No description provided for @freeUntilThen.
  ///
  /// In ar, this message translates to:
  /// **'حتى {time}، ثم {amount} كل دقيقتين.'**
  String freeUntilThen(String time, String amount);

  /// No description provided for @freeUntilThenEach.
  ///
  /// In ar, this message translates to:
  /// **'حتى {time}، ثم {amount} كل دقيقة.'**
  String freeUntilThenEach(String time, String amount);

  /// No description provided for @notMoreNow.
  ///
  /// In ar, this message translates to:
  /// **'لن يزيد بعد الآن.'**
  String get notMoreNow;

  /// No description provided for @growsUntil.
  ///
  /// In ar, this message translates to:
  /// **'يزيد {amount} كل دقيقتين، حتى {most}.'**
  String growsUntil(String amount, String most);

  /// No description provided for @growsEachUntil.
  ///
  /// In ar, this message translates to:
  /// **'يزيد {amount} كل دقيقة، حتى {most}.'**
  String growsEachUntil(String amount, String most);

  /// No description provided for @notMoreThan.
  ///
  /// In ar, this message translates to:
  /// **'لا يزيد عن {most}.'**
  String notMoreThan(String most);

  /// No description provided for @heMayLeaveFree.
  ///
  /// In ar, this message translates to:
  /// **'يستطيع {name} أن يذهب، ولا تدفع له شيئًا.'**
  String heMayLeaveFree(String name);

  /// No description provided for @heMayLeave.
  ///
  /// In ar, this message translates to:
  /// **'يستطيع {name} أن يذهب، وتدفع له {amount}.'**
  String heMayLeave(String name, String amount);

  /// No description provided for @yoursIfHeSits.
  ///
  /// In ar, this message translates to:
  /// **'تأخذه إن ركب.'**
  String get yoursIfHeSits;

  /// No description provided for @noChargeOffline.
  ///
  /// In ar, this message translates to:
  /// **'لا يُحسب الانتظار حتى يعود الإنترنت.'**
  String get noChargeOffline;

  /// No description provided for @noChargeUnsure.
  ///
  /// In ar, this message translates to:
  /// **'لا يُحسب الانتظار، لأننا لم نتأكد من مكان سيارتك.'**
  String get noChargeUnsure;

  /// No description provided for @nameIsLate.
  ///
  /// In ar, this message translates to:
  /// **'تأخر {name} عن موعده'**
  String nameIsLate(String name);

  /// No description provided for @lateAndComes.
  ///
  /// In ar, this message translates to:
  /// **'كان موعده {time}، ويصل قرابة {now}'**
  String lateAndComes(String time, String now);

  /// No description provided for @lateWas.
  ///
  /// In ar, this message translates to:
  /// **'كان موعده {time}'**
  String lateWas(String time);

  /// No description provided for @waitsAndCounts.
  ///
  /// In ar, this message translates to:
  /// **'الكابتن ما زال ينتظرك، والوقت يُحسب. الرمز محفوظ على هاتفك.'**
  String get waitsAndCounts;

  /// No description provided for @cancelFreeUntil.
  ///
  /// In ar, this message translates to:
  /// **'الإلغاء مجاني حتى {time}'**
  String cancelFreeUntil(String time);

  /// No description provided for @cancelFreeLate.
  ///
  /// In ar, this message translates to:
  /// **'الإلغاء مجاني لأنه تأخر'**
  String get cancelFreeLate;

  /// No description provided for @cancelFreeFar.
  ///
  /// In ar, this message translates to:
  /// **'الإلغاء مجاني، لأن السيارة لم تقترب منك.'**
  String get cancelFreeFar;

  /// No description provided for @cancelFree.
  ///
  /// In ar, this message translates to:
  /// **'الإلغاء مجاني'**
  String get cancelFree;

  /// No description provided for @cancelCosts.
  ///
  /// In ar, this message translates to:
  /// **'إن ألغيت الآن تدفع {amount}'**
  String cancelCosts(String amount);

  /// No description provided for @cancelCostsTitle.
  ///
  /// In ar, this message translates to:
  /// **'تدفع {amount} إن ألغيت'**
  String cancelCostsTitle(String amount);

  /// No description provided for @cancelLateWhat.
  ///
  /// In ar, this message translates to:
  /// **'تأخر {name} عن موعده، فلا تدفع شيئًا.'**
  String cancelLateWhat(String name);

  /// No description provided for @cancelFreeWhat.
  ///
  /// In ar, this message translates to:
  /// **'الإلغاء مجاني حتى {time}.'**
  String cancelFreeWhat(String time);

  /// No description provided for @cancelHereCosts.
  ///
  /// In ar, this message translates to:
  /// **'وصل {name} وهو ينتظرك.'**
  String cancelHereCosts(String name);

  /// No description provided for @cancelWayCosts.
  ///
  /// In ar, this message translates to:
  /// **'مضت {minutes} و{name} في الطريق إليك.'**
  String cancelWayCosts(String minutes, String name);

  /// No description provided for @heGetsAll.
  ///
  /// In ar, this message translates to:
  /// **'يأخذها هو كاملة، وتدفعها نقدًا مع رحلتك القادمة.'**
  String get heGetsAll;

  /// No description provided for @goOnWithRide.
  ///
  /// In ar, this message translates to:
  /// **'أكمل الرحلة'**
  String get goOnWithRide;

  /// No description provided for @noGoOnWithRide.
  ///
  /// In ar, this message translates to:
  /// **'لا، أكمل الرحلة'**
  String get noGoOnWithRide;

  /// No description provided for @cancelNotNow.
  ///
  /// In ar, this message translates to:
  /// **'لا يصل الإلغاء الآن'**
  String get cancelNotNow;

  /// No description provided for @cancelNotNowHere.
  ///
  /// In ar, this message translates to:
  /// **'{name} ما زال ينتظرك.'**
  String cancelNotNowHere(String name);

  /// No description provided for @cancelNotNowWay.
  ///
  /// In ar, this message translates to:
  /// **'{name} ما زال في الطريق إليك.'**
  String cancelNotNowWay(String name);

  /// No description provided for @callToCancel.
  ///
  /// In ar, this message translates to:
  /// **'اتصل بنا مكالمة عادية لنلغيها لك.'**
  String get callToCancel;

  /// No description provided for @callToCancelCosts.
  ///
  /// In ar, this message translates to:
  /// **'تدفع {amount} كالعادة.'**
  String callToCancelCosts(String amount);

  /// No description provided for @callTimeCounts.
  ///
  /// In ar, this message translates to:
  /// **'نحسب وقت اتصالك.'**
  String get callTimeCounts;

  /// No description provided for @cancelWhenBack.
  ///
  /// In ar, this message translates to:
  /// **'ألغِها من هنا حين يعود الإنترنت.'**
  String get cancelWhenBack;

  /// No description provided for @cancelDearerNow.
  ///
  /// In ar, this message translates to:
  /// **'مرّ الوقت المجاني، وصار الإلغاء يكلّفك {amount}.'**
  String cancelDearerNow(String amount);

  /// No description provided for @rideWasCancelled.
  ///
  /// In ar, this message translates to:
  /// **'أُلغيت الرحلة'**
  String get rideWasCancelled;

  /// No description provided for @nameLeftWithoutYou.
  ///
  /// In ar, this message translates to:
  /// **'ذهب {name} ولم يجدك'**
  String nameLeftWithoutYou(String name);

  /// No description provided for @minuteByMinute.
  ///
  /// In ar, this message translates to:
  /// **'هذا ما حدث، دقيقة بدقيقة.'**
  String get minuteByMinute;

  /// No description provided for @cancelledInTime.
  ///
  /// In ar, this message translates to:
  /// **'ألغيتها في وقتها، فلا تدفع شيئًا.'**
  String get cancelledInTime;

  /// No description provided for @cancelledFar.
  ///
  /// In ar, this message translates to:
  /// **'لم تقترب السيارة منك، فلا تدفع شيئًا.'**
  String get cancelledFar;

  /// No description provided for @cancelledByTeam.
  ///
  /// In ar, this message translates to:
  /// **'ألغاها فريقنا كما طلبت، ولا تدفع شيئًا.'**
  String get cancelledByTeam;

  /// No description provided for @stepAccepted.
  ///
  /// In ar, this message translates to:
  /// **'قبل {name} رحلتك'**
  String stepAccepted(String name);

  /// No description provided for @stepCameTo.
  ///
  /// In ar, this message translates to:
  /// **'وصل إلى {place}'**
  String stepCameTo(String place);

  /// No description provided for @stepCame.
  ///
  /// In ar, this message translates to:
  /// **'وصل إلى مكان الالتقاء'**
  String get stepCame;

  /// No description provided for @stepWaitedLeft.
  ///
  /// In ar, this message translates to:
  /// **'انتظرك {minutes} ثم ذهب'**
  String stepWaitedLeft(String minutes);

  /// No description provided for @stepLateFor.
  ///
  /// In ar, this message translates to:
  /// **'موعده، ولم يصل'**
  String get stepLateFor;

  /// No description provided for @stepCancelled.
  ///
  /// In ar, this message translates to:
  /// **'ألغيت الرحلة'**
  String get stepCancelled;

  /// No description provided for @stepCancelledJustAfter.
  ///
  /// In ar, this message translates to:
  /// **'ألغيتها بعد أكثر من {minutes}'**
  String stepCancelledJustAfter(String minutes);

  /// No description provided for @stepCancelledAfter.
  ///
  /// In ar, this message translates to:
  /// **'ألغيتها بعد {minutes}'**
  String stepCancelledAfter(String minutes);

  /// No description provided for @stepCancelledSoon.
  ///
  /// In ar, this message translates to:
  /// **'ألغيتها بعد أقل من دقيقة'**
  String get stepCancelledSoon;

  /// No description provided for @stepTeamCancelled.
  ///
  /// In ar, this message translates to:
  /// **'ألغاها فريق نوينا لك'**
  String get stepTeamCancelled;

  /// No description provided for @penaltyFor.
  ///
  /// In ar, this message translates to:
  /// **'تعويض لـ{name}'**
  String penaltyFor(String name);

  /// No description provided for @cashWithNext.
  ///
  /// In ar, this message translates to:
  /// **'نقدًا، مع رحلتك القادمة'**
  String get cashWithNext;

  /// No description provided for @youPayWord.
  ///
  /// In ar, this message translates to:
  /// **'تدفع'**
  String get youPayWord;

  /// No description provided for @nothingOnYou.
  ///
  /// In ar, this message translates to:
  /// **'لا شيء عليك'**
  String get nothingOnYou;

  /// No description provided for @heGetsItWhole.
  ///
  /// In ar, this message translates to:
  /// **'يصل إليه كاملًا. لا تأخذ نوينا منه شيئًا. تستطيع أن تعترض لاحقًا من الرئيسية.'**
  String get heGetsItWhole;

  /// No description provided for @notTrueObject.
  ///
  /// In ar, this message translates to:
  /// **'هذا غير صحيح، أعترض'**
  String get notTrueObject;

  /// No description provided for @nothingLeftOnYou.
  ///
  /// In ar, this message translates to:
  /// **'لم يبق عليك شيء.'**
  String get nothingLeftOnYou;

  /// No description provided for @penaltyReaches.
  ///
  /// In ar, this message translates to:
  /// **'{count, plural, =1{يصل تعويض {amount} إلى صاحبه.} other{تصل تعويضات {amount} إلى أصحابها.}}'**
  String penaltyReaches(int count, String amount);

  /// No description provided for @penaltiesOnYou.
  ///
  /// In ar, this message translates to:
  /// **'تعويضات عليك'**
  String get penaltiesOnYou;

  /// No description provided for @onePenaltyOnYou.
  ///
  /// In ar, this message translates to:
  /// **'عليك تعويض {amount}'**
  String onePenaltyOnYou(String amount);

  /// No description provided for @somePenaltiesOnYou.
  ///
  /// In ar, this message translates to:
  /// **'عليك تعويضات {amount}'**
  String somePenaltiesOnYou(String amount);

  /// No description provided for @youPayWithNext.
  ///
  /// In ar, this message translates to:
  /// **'تدفعها نقدًا مع رحلتك القادمة'**
  String get youPayWithNext;

  /// No description provided for @talkFirst.
  ///
  /// In ar, this message translates to:
  /// **'تكلّم معنا أولًا'**
  String get talkFirst;

  /// No description provided for @talkBeforeOrder.
  ///
  /// In ar, this message translates to:
  /// **'تكلّم معنا قبل أن تطلب'**
  String get talkBeforeOrder;

  /// No description provided for @unpaidPenalties.
  ///
  /// In ar, this message translates to:
  /// **'{count, plural, =1{تعويض لم يُدفع} =2{تعويضان لم يُدفعا} few{{count} تعويضات لم تُدفع} many{{count} تعويضًا لم يُدفع} other{{count} تعويض لم يُدفع}}'**
  String unpaidPenalties(int count);

  /// No description provided for @talkFirstWhat.
  ///
  /// In ar, this message translates to:
  /// **'{count, plural, =1{كابتن ذهب إليك ولم يصله تعويضه} =2{كابتنان ذهبا إليك ولم يصلهما تعويضهما} few{{count} كباتن ذهبوا إليك ولم يصلهم تعويضهم} many{{count} كابتنًا ذهبوا إليك ولم يصلهم تعويضهم} other{{count} كابتن ذهبوا إليك ولم يصلهم تعويضهم}}. نتفق معك في مكالمة، ثم تطلب كالعادة.'**
  String talkFirstWhat(int count);

  /// No description provided for @theSum.
  ///
  /// In ar, this message translates to:
  /// **'المجموع'**
  String get theSum;

  /// No description provided for @cashForCaptains.
  ///
  /// In ar, this message translates to:
  /// **'نقدًا، للكباتن'**
  String get cashForCaptains;

  /// No description provided for @oneIsWrong.
  ///
  /// In ar, this message translates to:
  /// **'واحد منها غير صحيح؟ افتحه واعترض.'**
  String get oneIsWrong;

  /// No description provided for @writeToUsShort.
  ///
  /// In ar, this message translates to:
  /// **'اكتب لنا'**
  String get writeToUsShort;

  /// No description provided for @captainDidNotFind.
  ///
  /// In ar, this message translates to:
  /// **'لم يجدك الكابتن'**
  String get captainDidNotFind;

  /// No description provided for @lateCancel.
  ///
  /// In ar, this message translates to:
  /// **'إلغاء متأخر'**
  String get lateCancel;

  /// No description provided for @dayAndRide.
  ///
  /// In ar, this message translates to:
  /// **'{day}، رحلة {number}'**
  String dayAndRide(String day, String number);

  /// No description provided for @lookAtObjection.
  ///
  /// In ar, this message translates to:
  /// **'نراجع اعتراضك'**
  String get lookAtObjection;

  /// No description provided for @doNotPayYet.
  ///
  /// In ar, this message translates to:
  /// **'لا تدفعه حتى نجيب.'**
  String get doNotPayYet;

  /// No description provided for @doNotPaySoMuch.
  ///
  /// In ar, this message translates to:
  /// **'لا تدفع {amount} حتى نجيب'**
  String doNotPaySoMuch(String amount);

  /// No description provided for @objectionTaken.
  ///
  /// In ar, this message translates to:
  /// **'قبلنا اعتراضك'**
  String get objectionTaken;

  /// No description provided for @payNothingOf.
  ///
  /// In ar, this message translates to:
  /// **'لا تدفع {amount}'**
  String payNothingOf(String amount);

  /// No description provided for @penaltyWaivedByUs.
  ///
  /// In ar, this message translates to:
  /// **'ألغينا تعويضًا كان عليك'**
  String get penaltyWaivedByUs;

  /// No description provided for @penaltyStays.
  ///
  /// In ar, this message translates to:
  /// **'يبقى التعويض'**
  String get penaltyStays;

  /// No description provided for @collectingNow.
  ///
  /// In ar, this message translates to:
  /// **'تدفعه مع رحلتك الجارية. تستطيع أن تعترض بعدها.'**
  String get collectingNow;

  /// No description provided for @notCorrect.
  ///
  /// In ar, this message translates to:
  /// **'هذا غير صحيح'**
  String get notCorrect;

  /// No description provided for @openObjection.
  ///
  /// In ar, this message translates to:
  /// **'افتح الاعتراض'**
  String get openObjection;

  /// No description provided for @nothingOwedWhat.
  ///
  /// In ar, this message translates to:
  /// **'إن ألغيت متأخرًا أو لم يجدك الكابتن، يظهر المبلغ هنا.'**
  String get nothingOwedWhat;

  /// No description provided for @objectionWord.
  ///
  /// In ar, this message translates to:
  /// **'اعتراض'**
  String get objectionWord;

  /// No description provided for @yourObjection.
  ///
  /// In ar, this message translates to:
  /// **'اعتراضك'**
  String get yourObjection;

  /// No description provided for @whatHappenedQuestion.
  ///
  /// In ar, this message translates to:
  /// **'ماذا حدث؟'**
  String get whatHappenedQuestion;

  /// No description provided for @whyThereNotFound.
  ///
  /// In ar, this message translates to:
  /// **'كنت في المكان ولم أجده'**
  String get whyThereNotFound;

  /// No description provided for @whyElsewhere.
  ///
  /// In ar, this message translates to:
  /// **'وقف في مكان آخر'**
  String get whyElsewhere;

  /// No description provided for @whyNoCall.
  ///
  /// In ar, this message translates to:
  /// **'لم يتصل بي'**
  String get whyNoCall;

  /// No description provided for @whyAskedToCancel.
  ///
  /// In ar, this message translates to:
  /// **'الكابتن طلب مني أن ألغي'**
  String get whyAskedToCancel;

  /// No description provided for @whyNotMoving.
  ///
  /// In ar, this message translates to:
  /// **'لم يكن يتحرك نحوي'**
  String get whyNotMoving;

  /// No description provided for @whyWasLate.
  ///
  /// In ar, this message translates to:
  /// **'تأخر عن موعده'**
  String get whyWasLate;

  /// No description provided for @writeWhatWeShouldKnow.
  ///
  /// In ar, this message translates to:
  /// **'اكتب ما تريد أن نعرفه'**
  String get writeWhatWeShouldKnow;

  /// No description provided for @weSeeAndAsk.
  ///
  /// In ar, this message translates to:
  /// **'نرى أين كانت السيارة وكم انتظرت، ونسأل الكابتن.'**
  String get weSeeAndAsk;

  /// No description provided for @chooseWhy.
  ///
  /// In ar, this message translates to:
  /// **'اختر السبب أو اكتبه'**
  String get chooseWhy;

  /// No description provided for @sendObjection.
  ///
  /// In ar, this message translates to:
  /// **'أرسل الاعتراض'**
  String get sendObjection;

  /// No description provided for @payNothingUntil.
  ///
  /// In ar, this message translates to:
  /// **'لا تدفع شيئًا حتى نجيب.'**
  String get payNothingUntil;

  /// No description provided for @youAreRight.
  ///
  /// In ar, this message translates to:
  /// **'معك حق'**
  String get youAreRight;

  /// No description provided for @andPayNothing.
  ///
  /// In ar, this message translates to:
  /// **'{reason} لا تدفع شيئًا.'**
  String andPayNothing(String reason);

  /// No description provided for @andPayWithNext.
  ///
  /// In ar, this message translates to:
  /// **'{reason} تدفعه مع رحلتك القادمة.'**
  String andPayWithNext(String reason);

  /// No description provided for @youWroteThat.
  ///
  /// In ar, this message translates to:
  /// **'كتبت: «{words}»'**
  String youWroteThat(String words);

  /// No description provided for @weLookAndAsk.
  ///
  /// In ar, this message translates to:
  /// **'نرى أين كانت السيارة ونسأل {name}'**
  String weLookAndAsk(String name);

  /// No description provided for @answerBeforeThen.
  ///
  /// In ar, this message translates to:
  /// **'نجيبك قبل هذا الموعد'**
  String get answerBeforeThen;

  /// No description provided for @answerCame.
  ///
  /// In ar, this message translates to:
  /// **'وصلك الجواب'**
  String get answerCame;

  /// No description provided for @nowWord.
  ///
  /// In ar, this message translates to:
  /// **'الآن'**
  String get nowWord;

  /// No description provided for @rideWithNumber.
  ///
  /// In ar, this message translates to:
  /// **'رحلة {number}'**
  String rideWithNumber(String number);

  /// No description provided for @penaltyWasPaid.
  ///
  /// In ar, this message translates to:
  /// **'دفعت هذا التعويض، فلا يمكن الاعتراض عليه الآن. اكتب لفريق نوينا.'**
  String get penaltyWasPaid;

  /// No description provided for @penaltyIsCollected.
  ///
  /// In ar, this message translates to:
  /// **'هذا التعويض على رحلتك الجارية. اعترض بعد أن تنتهي.'**
  String get penaltyIsCollected;

  /// No description provided for @penaltyIsOver.
  ///
  /// In ar, this message translates to:
  /// **'انتهى أمر هذا التعويض. لا تحتاج إلى اعتراض.'**
  String get penaltyIsOver;

  /// No description provided for @withPenalty.
  ///
  /// In ar, this message translates to:
  /// **'منها {amount} تعويض لكابتن آخر'**
  String withPenalty(String amount);

  /// No description provided for @promisedFor.
  ///
  /// In ar, this message translates to:
  /// **'موعدك {time}'**
  String promisedFor(String time);

  /// No description provided for @youAreLate.
  ///
  /// In ar, this message translates to:
  /// **'تأخرت عن موعدك {time}. إن ألغى {name} الآن فلا تعويض لك.'**
  String youAreLate(String time, String name);

  /// No description provided for @nameDidNotCome.
  ///
  /// In ar, this message translates to:
  /// **'{name} لم يأتِ'**
  String nameDidNotCome(String name);

  /// No description provided for @didNameNotCome.
  ///
  /// In ar, this message translates to:
  /// **'لم يأتِ {name}؟'**
  String didNameNotCome(String name);

  /// No description provided for @didNotComeTitle.
  ///
  /// In ar, this message translates to:
  /// **'لم يأتِ {name}'**
  String didNotComeTitle(String name);

  /// No description provided for @waitFirst.
  ///
  /// In ar, this message translates to:
  /// **'انتظر {minutes} أولًا، واتصل قبل أن تذهب.'**
  String waitFirst(String minutes);

  /// No description provided for @weRecordPenalty.
  ///
  /// In ar, this message translates to:
  /// **'نسجّل لك تعويض {amount}. يدخل رصيدك حين يدفعه {name} مع رحلة قادمة، وقد يتأخر.'**
  String weRecordPenalty(String amount, String name);

  /// No description provided for @leaveWithoutPenalty.
  ///
  /// In ar, this message translates to:
  /// **'تستطيع أن تذهب، ولا يؤثر هذا عليك.'**
  String get leaveWithoutPenalty;

  /// No description provided for @ifHeComes.
  ///
  /// In ar, this message translates to:
  /// **'إن انتظرت وركب، تأخذ ثمن الانتظار.'**
  String get ifHeComes;

  /// No description provided for @ifHeComesNow.
  ///
  /// In ar, this message translates to:
  /// **'إن انتظرت وركب، تأخذ ثمن الانتظار، وهو {amount} الآن.'**
  String ifHeComesNow(String amount);

  /// No description provided for @callName.
  ///
  /// In ar, this message translates to:
  /// **'اتصل بـ{name}'**
  String callName(String name);

  /// No description provided for @ofItWaiting.
  ///
  /// In ar, this message translates to:
  /// **'منها {amount} بسبب الانتظار.'**
  String ofItWaiting(String amount);

  /// No description provided for @inYourHand.
  ///
  /// In ar, this message translates to:
  /// **'في يدك'**
  String get inYourHand;

  /// No description provided for @inYourBalance.
  ///
  /// In ar, this message translates to:
  /// **'رصيدك'**
  String get inYourBalance;

  /// No description provided for @discountOfCustomer.
  ///
  /// In ar, this message translates to:
  /// **'خصم الزبون'**
  String get discountOfCustomer;

  /// No description provided for @penaltyOfOther.
  ///
  /// In ar, this message translates to:
  /// **'تعويض لكابتن آخر'**
  String get penaltyOfOther;

  /// No description provided for @weMovePenalty.
  ///
  /// In ar, this message translates to:
  /// **'ننقل التعويض لصاحبه'**
  String get weMovePenalty;

  /// No description provided for @ourCommissionFrom.
  ///
  /// In ar, this message translates to:
  /// **'عمولتنا من {amount}'**
  String ourCommissionFrom(String amount);

  /// No description provided for @staysForYou.
  ///
  /// In ar, this message translates to:
  /// **'يبقى لك'**
  String get staysForYou;

  /// No description provided for @onlyThePrice.
  ///
  /// In ar, this message translates to:
  /// **'السعر فقط، {amount}'**
  String onlyThePrice(String amount);

  /// No description provided for @onlyThePriceWhat.
  ///
  /// In ar, this message translates to:
  /// **'يبقى التعويض على {name}، ولا ينقص رصيدك بسببه'**
  String onlyThePriceWhat(String name);

  /// No description provided for @anotherAmount.
  ///
  /// In ar, this message translates to:
  /// **'مبلغ غير ذلك'**
  String get anotherAmount;

  /// No description provided for @anotherAmountWhat.
  ///
  /// In ar, this message translates to:
  /// **'اكتبه ونراجعه معك'**
  String get anotherAmountWhat;

  /// No description provided for @weSawYouThere.
  ///
  /// In ar, this message translates to:
  /// **'سجّلنا أنك كنت هناك. لا يؤثر هذا عليك.'**
  String get weSawYouThere;

  /// No description provided for @youAccepted.
  ///
  /// In ar, this message translates to:
  /// **'قبلت الرحلة'**
  String get youAccepted;

  /// No description provided for @youCameTo.
  ///
  /// In ar, this message translates to:
  /// **'وصلت إلى {place}'**
  String youCameTo(String place);

  /// No description provided for @youCame.
  ///
  /// In ar, this message translates to:
  /// **'وصلت إلى مكان الالتقاء'**
  String get youCame;

  /// No description provided for @youWaited.
  ///
  /// In ar, this message translates to:
  /// **'انتظرت {minutes}'**
  String youWaited(String minutes);

  /// No description provided for @youWaitedCalled.
  ///
  /// In ar, this message translates to:
  /// **'انتظرت {minutes} واتصلت {times, plural, =1{مرة} =2{مرتين} few{{times} مرات} many{{times} مرة} other{{times} مرة}}'**
  String youWaitedCalled(String minutes, int times);

  /// No description provided for @yourTimePassed.
  ///
  /// In ar, this message translates to:
  /// **'موعدك، ولم تصل'**
  String get yourTimePassed;

  /// No description provided for @nameCancelledIt.
  ///
  /// In ar, this message translates to:
  /// **'ألغى {name}'**
  String nameCancelledIt(String name);

  /// No description provided for @nameCancelledOnWay.
  ///
  /// In ar, this message translates to:
  /// **'ألغى {name} وأنت في الطريق'**
  String nameCancelledOnWay(String name);

  /// No description provided for @nameCancelledHere.
  ///
  /// In ar, this message translates to:
  /// **'ألغى {name} وأنت تنتظره'**
  String nameCancelledHere(String name);

  /// No description provided for @nameCancelledAfter.
  ///
  /// In ar, this message translates to:
  /// **'ألغى {name} بعد {minutes}'**
  String nameCancelledAfter(String name, String minutes);

  /// No description provided for @teamCancelledForHim.
  ///
  /// In ar, this message translates to:
  /// **'ألغاها فريقنا، لأن {name} اتصل بنا'**
  String teamCancelledForHim(String name);

  /// No description provided for @penaltyRecorded.
  ///
  /// In ar, this message translates to:
  /// **'تعويض مسجّل لك'**
  String get penaltyRecorded;

  /// No description provided for @notPaidYet.
  ///
  /// In ar, this message translates to:
  /// **'لم يُدفع بعد'**
  String get notPaidYet;

  /// No description provided for @penaltyWord.
  ///
  /// In ar, this message translates to:
  /// **'تعويض'**
  String get penaltyWord;

  /// No description provided for @noPenaltyLate.
  ///
  /// In ar, this message translates to:
  /// **'لا شيء، لأن الموعد مضى'**
  String get noPenaltyLate;

  /// No description provided for @noPenaltyInTime.
  ///
  /// In ar, this message translates to:
  /// **'لا شيء، الإلغاء في وقته'**
  String get noPenaltyInTime;

  /// No description provided for @noPenaltyFar.
  ///
  /// In ar, this message translates to:
  /// **'لا شيء، لأن السيارة لم تقترب'**
  String get noPenaltyFar;

  /// No description provided for @noPenaltyLateThere.
  ///
  /// In ar, this message translates to:
  /// **'لا تعويض، لأنك وصلت بعد موعدك.'**
  String get noPenaltyLateThere;

  /// No description provided for @noPenaltyUnheard.
  ///
  /// In ar, this message translates to:
  /// **'لا تعويض، لأن وصولك لم يبلغنا في وقته.'**
  String get noPenaltyUnheard;

  /// No description provided for @noPenaltyPlace.
  ///
  /// In ar, this message translates to:
  /// **'لا تعويض، لأننا لم نستطع التأكد من مكان السيارة.'**
  String get noPenaltyPlace;

  /// No description provided for @penaltyWhenOnline.
  ///
  /// In ar, this message translates to:
  /// **'نخبرك بالتعويض حين يعود الإنترنت.'**
  String get penaltyWhenOnline;

  /// No description provided for @nothingHere.
  ///
  /// In ar, this message translates to:
  /// **'لا شيء'**
  String get nothingHere;

  /// No description provided for @comesWhenPaid.
  ///
  /// In ar, this message translates to:
  /// **'يدخل رصيدك كاملًا، بلا عمولة، حين يدفعه {name} مع رحلته القادمة. لا نعرف متى، وقد لا يعود.'**
  String comesWhenPaid(String name);

  /// No description provided for @penaltyCame.
  ///
  /// In ar, this message translates to:
  /// **'وصلك تعويض {amount}'**
  String penaltyCame(String amount);

  /// No description provided for @penaltyCameWhat.
  ///
  /// In ar, this message translates to:
  /// **'كاملًا، عن رحلة {number}'**
  String penaltyCameWhat(String number);

  /// No description provided for @nameObjects.
  ///
  /// In ar, this message translates to:
  /// **'{name} يعترض على تعويضك'**
  String nameObjects(String name);

  /// No description provided for @nameObjectsWhat.
  ///
  /// In ar, this message translates to:
  /// **'نراجعه ونخبرك قبل {time}. قد نسألك سؤالًا.'**
  String nameObjectsWhat(String time);

  /// No description provided for @nameObjectsLate.
  ///
  /// In ar, this message translates to:
  /// **'نراجعه ونخبرك قريبًا.'**
  String get nameObjectsLate;

  /// No description provided for @penaltyIsRecorded.
  ///
  /// In ar, this message translates to:
  /// **'تعويض {amount} مسجّل لك'**
  String penaltyIsRecorded(String amount);

  /// No description provided for @penaltiesRecorded.
  ///
  /// In ar, this message translates to:
  /// **'تعويضات {amount} مسجّلة لك'**
  String penaltiesRecorded(String amount);

  /// No description provided for @comesWhenItIsPaid.
  ///
  /// In ar, this message translates to:
  /// **'يدخل رصيدك حين يُدفع'**
  String get comesWhenItIsPaid;

  /// No description provided for @penaltyDoesNotCome.
  ///
  /// In ar, this message translates to:
  /// **'لن يصلك تعويض رحلة {number}'**
  String penaltyDoesNotCome(String number);

  /// No description provided for @weTookObjection.
  ///
  /// In ar, this message translates to:
  /// **'قبلنا اعتراض {name}: {reason} لم نخصم منك شيئًا.'**
  String weTookObjection(String name, String reason);

  /// No description provided for @weWaivedIt.
  ///
  /// In ar, this message translates to:
  /// **'{reason} لم نخصم منك شيئًا.'**
  String weWaivedIt(String reason);

  /// No description provided for @penaltyStaysYours.
  ///
  /// In ar, this message translates to:
  /// **'بقي تعويض رحلة {number} لك'**
  String penaltyStaysYours(String number);

  /// No description provided for @penaltiesNotPaid.
  ///
  /// In ar, this message translates to:
  /// **'تعويضات لم تُدفع بعد'**
  String get penaltiesNotPaid;

  /// No description provided for @nameAndRide.
  ///
  /// In ar, this message translates to:
  /// **'{name}، رحلة {number}'**
  String nameAndRide(String name, String number);

  /// No description provided for @comesWhenHePays.
  ///
  /// In ar, this message translates to:
  /// **'يدخل رصيدك حين يدفعه'**
  String get comesWhenHePays;

  /// No description provided for @weLookAtHis.
  ///
  /// In ar, this message translates to:
  /// **'نراجع اعتراض {name}'**
  String weLookAtHis(String name);

  /// No description provided for @linePenaltyOut.
  ///
  /// In ar, this message translates to:
  /// **'تعويض نقلناه إلى كابتن آخر'**
  String get linePenaltyOut;

  /// No description provided for @linePenaltyIn.
  ///
  /// In ar, this message translates to:
  /// **'تعويض رحلة أُلغيت'**
  String get linePenaltyIn;

  /// No description provided for @penaltiesAreLost.
  ///
  /// In ar, this message translates to:
  /// **'تعويضاتك التي لم تُدفع تضيع، وهي {amount}.'**
  String penaltiesAreLost(String amount);

  /// No description provided for @askAboutPenalty.
  ///
  /// In ar, this message translates to:
  /// **'نسألك عن تعويض رحلة {number}'**
  String askAboutPenalty(String number);

  /// No description provided for @whatHappenedOnWay.
  ///
  /// In ar, this message translates to:
  /// **'ماذا حدث في الطريق إليه؟'**
  String get whatHappenedOnWay;

  /// No description provided for @whatHappenedAtPickup.
  ///
  /// In ar, this message translates to:
  /// **'ماذا حدث عند مكان الالتقاء؟'**
  String get whatHappenedAtPickup;

  /// No description provided for @hearYouPenalty.
  ///
  /// In ar, this message translates to:
  /// **'كتب لنا {name} اعتراضًا على هذا التعويض. نريد أن نسمعك قبل أن نقرر.'**
  String hearYouPenalty(String name);

  /// No description provided for @minutesAlone.
  ///
  /// In ar, this message translates to:
  /// **'{count, plural, =1{دقيقة واحدة} =2{دقيقتان} few{{count} دقائق} many{{count} دقيقة} other{{count} دقيقة}}'**
  String minutesAlone(int count);

  /// No description provided for @objectedNotCounted.
  ///
  /// In ar, this message translates to:
  /// **'نراجع اعتراضك، لا يُحسب الآن'**
  String get objectedNotCounted;

  /// No description provided for @youPayNothing.
  ///
  /// In ar, this message translates to:
  /// **'لا تدفع شيئًا.'**
  String get youPayNothing;

  /// No description provided for @penaltyPaidTitle.
  ///
  /// In ar, this message translates to:
  /// **'دفعت هذا التعويض'**
  String get penaltyPaidTitle;

  /// No description provided for @nothingLeftOfIt.
  ///
  /// In ar, this message translates to:
  /// **'لم يبق عليك شيء منه.'**
  String get nothingLeftOfIt;

  /// No description provided for @cancelOnWay.
  ///
  /// In ar, this message translates to:
  /// **'{name} في الطريق إليك.'**
  String cancelOnWay(String name);

  /// No description provided for @penaltyOfRide.
  ///
  /// In ar, this message translates to:
  /// **'تعويض {amount} على هذه الرحلة'**
  String penaltyOfRide(String amount);

  /// No description provided for @withOwnPenalty.
  ///
  /// In ar, this message translates to:
  /// **'منها {amount} تعويضك من رحلة سابقة'**
  String withOwnPenalty(String amount);

  /// No description provided for @ownPenalty.
  ///
  /// In ar, this message translates to:
  /// **'تعويضك من رحلة سابقة'**
  String get ownPenalty;

  /// No description provided for @onlyNothing.
  ///
  /// In ar, this message translates to:
  /// **'لا شيء، لم يدفع التعويض'**
  String get onlyNothing;
}

class _TextsDelegate extends LocalizationsDelegate<Texts> {
  const _TextsDelegate();

  @override
  Future<Texts> load(Locale locale) {
    return SynchronousFuture<Texts>(lookupTexts(locale));
  }

  @override
  bool isSupported(Locale locale) => <String>['ar'].contains(locale.languageCode);

  @override
  bool shouldReload(_TextsDelegate old) => false;
}

Texts lookupTexts(Locale locale) {
  // Lookup logic when only language code is specified.
  switch (locale.languageCode) {
    case 'ar':
      return TextsAr();
  }

  throw FlutterError(
    'Texts.delegate failed to load unsupported locale "$locale". This is likely '
    'an issue with the localizations generation tool. Please file an issue '
    'on GitHub with a reproducible sample app and the gen-l10n configuration '
    'that was used.',
  );
}
