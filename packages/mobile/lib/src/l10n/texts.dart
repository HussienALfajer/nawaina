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
  /// **'جهّز هذه الأوراق، ثم اتصل بنا:'**
  String get joinPapers;

  /// No description provided for @joinIdentity.
  ///
  /// In ar, this message translates to:
  /// **'الهوية'**
  String get joinIdentity;

  /// No description provided for @joinLicence.
  ///
  /// In ar, this message translates to:
  /// **'رخصة القيادة'**
  String get joinLicence;

  /// No description provided for @joinRecord.
  ///
  /// In ar, this message translates to:
  /// **'ورقة «لا حكم عليه» حديثة'**
  String get joinRecord;

  /// No description provided for @joinCar.
  ///
  /// In ar, this message translates to:
  /// **'أوراق السيارة وصور لها'**
  String get joinCar;

  /// No description provided for @joinThen.
  ///
  /// In ar, this message translates to:
  /// **'نراجعها ونقابلك ونفحص السيارة، ثم نفتح حسابك.'**
  String get joinThen;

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

  /// No description provided for @soonOrders.
  ///
  /// In ar, this message translates to:
  /// **'من هنا تطلب سيارتك قريبًا.'**
  String get soonOrders;

  /// No description provided for @soonOrdersCaptain.
  ///
  /// In ar, this message translates to:
  /// **'هنا تصلك الطلبات قريبًا.'**
  String get soonOrdersCaptain;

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

  /// No description provided for @cashFinal.
  ///
  /// In ar, this message translates to:
  /// **'نقدًا، سعر نهائي'**
  String get cashFinal;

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

  /// No description provided for @cancelDoesNotArrive.
  ///
  /// In ar, this message translates to:
  /// **'لا يصل الإلغاء الآن، والكابتن ما زال في الطريق.'**
  String get cancelDoesNotArrive;

  /// No description provided for @cancelDoesNotArriveCall.
  ///
  /// In ar, this message translates to:
  /// **'لا يصل الإلغاء الآن، والكابتن ما زال في الطريق. إن استعجلت فاتصل بنا.'**
  String get cancelDoesNotArriveCall;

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
  /// **'فقط إن غيّرت الوجهة في الطريق. ترى السعر الجديد وتوافق عليه قبل أن يتغيّر شيء.'**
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
