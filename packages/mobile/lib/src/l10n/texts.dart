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

  /// No description provided for @title.
  ///
  /// In ar, this message translates to:
  /// **'فحص الاتصال'**
  String get title;

  /// No description provided for @nothingYet.
  ///
  /// In ar, this message translates to:
  /// **'لم تجرّب الاتصال بعد.'**
  String get nothingYet;

  /// No description provided for @tryIt.
  ///
  /// In ar, this message translates to:
  /// **'جرّب الاتصال'**
  String get tryIt;

  /// No description provided for @waiting.
  ///
  /// In ar, this message translates to:
  /// **'جارٍ الاتصال…'**
  String get waiting;

  /// No description provided for @slow.
  ///
  /// In ar, this message translates to:
  /// **'الاتصال بطيء، ما زلنا نحاول…'**
  String get slow;

  /// No description provided for @saved.
  ///
  /// In ar, this message translates to:
  /// **'وصل طلبك وحُفظ برقم {number} عند الساعة {time} بتوقيت سوريا.'**
  String saved(String number, String time);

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
