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
