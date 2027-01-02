# Glossary

One word per concept, everywhere: specs, code, database, API and screens. The Arabic column is the word users see. When a new concept appears in a spec, add it here first.

"Trip" is not a term in this project, because it could mean any of three things. Say **ride**, **departure** or **travel trip**.

## People and organisations

| Arabic | English | In code | Meaning |
| --- | --- | --- | --- |
| الزبون | customer | `customer` | The person who orders or books. May order for someone else |
| الراكب | passenger | `passenger` | The person who travels; one booking can have several |
| الكابتن | captain | `captain` | A driver who brings a car, their own or another person's with a written agreement, and pays Nawaina a commission (D-002, CAP-7) |
| الشركة | company | `company` | A contracted coach, travel or Umrah business. The tenant of the office system |
| المكتب | office | `office` | A place where a company sells. A company has one or more (branches in F110) |
| الموظف | employee | `employee` | Someone who works in the office system: owner, manager, seller or accountant |
| موظف الهاتف | phone agent | `phoneAgent` | Nawaina staff who enter phone orders (F015, F076) |
| فريق الدعم | support team | `support` | Nawaina staff on duty for emergencies and complaints |
| المالك | owner | `owner` | Of Nawaina, in the admin panel. In the office system «المالك» is the owner of the company |
| مراجع الكباتن | captain reviewer | `captainReviewer` | Nawaina staff who read the documents of captains (F082) |
| المتقدم | applicant | `applicant` | Someone who asked to become a captain and is not one yet |
| صاحب السيارة | car owner | `carOwner` | Whose name is on the car's papers, when it is not the captain (CAP-7) |
| المحاسب | accountant | `accountant` | Nawaina staff who look after money |
| وكيل الشحن | top-up agent | `topUpAgent` | A local shop where captains top up in cash (F044) |
| المعتمر | pilgrim | `pilgrim` | A passenger on an Umrah trip |
| سائق الباص | coach driver | `coachDriver` | Employed by the company; never called captain |

## Taxi

| Arabic | English | In code | Meaning |
| --- | --- | --- | --- |
| رحلة تكسي | ride | `ride` | One taxi order from request to end |
| السعر المقفل | locked price | `lockedPrice` | The price agreed before ordering (INV-2) |
| التعرفة | tariff | `tariff` | The rules that produce a price: opening amount, per km, per minute, minimum |
| العرض على الكابتن | offer | `rideOffer` | One ride shown to one captain for a few seconds |
| الدفعة | round | `round` | The captains who are asked at the same time. After it, the next ones (RIDE-10) |
| علامة على رحلة | mark | `marks` | Something about a ride that the office should look at, such as a start with a wrong code. It changes nothing by itself |
| نقطة الالتقاء | pickup point | `pickup` | Where the captain meets the customer |
| معلم | landmark | `landmark` | A named place people actually use, such as a mosque or a roundabout |
| رمز البدء | start code | `startCode` | The four digits that start the ride (F008) |
| حدود المدينة | city border | `cityBorder` | The line the owner draws: inside it the city rate per km, outside it the higher one (RIDE-5). On the road to Aleppo it says where Azaz ends for somebody who gets out early (RIDE-37) |
| منطقة الخدمة | service area | `serviceArea` | The line the owner draws: no ride starts or ends outside it, except one between it and «حدود حلب» |
| عرض السعر | quote | `rideQuote` | The price of one route for one customer, valid for a few minutes. An order uses it once |
| فترة التعرفة | tariff period | `tariffPeriod` | A part of the day, or of one date, with its own amounts in a tariff |
| الطريق المقطوع | driven part | `drivenPart` | The best route from the pickup point to where the car is now. A detour does not lengthen it |
| الانتظار | waiting | `waiting` | Time after actual arrival, free at first, then charged |
| الغرامة، «تعويض الكابتن» | penalty | `penalty` | An amount recorded on the customer's next ride, for the captain who was let down (F013, MON-21). Screens say «تعويض» |
| السعر المعلن | published price | `publishedPrice` | The price of a whole car between Azaz and one named point in Aleppo (RIDE-7). Not «الخط», which belongs to coaches |
| اعتراض | objection | `objection` | The customer says that a penalty is not right. It is not collected until a person has decided (RIDE-42) |
| جدول حلب، «حدود حلب» | Aleppo table, Aleppo area | `aleppoTable`, `aleppo` | The published prices by point, and the line the owner draws around the part of Aleppo that we drive to (RIDE-7) |
| باب | door | `door` | A named entrance of a big landmark (RIDE-44) |
| طلب بالهاتف | phone order | `channel: 'phone'` | A ride that a phone agent entered for a caller (RIDE-8) |

## Safety and trust

| Arabic | English | In code | Meaning |
| --- | --- | --- | --- |
| نداء استغاثة | alarm | `alarm` | What the emergency button starts, from the press until the team closes it |
| المناوبة، المناوب | duty, person on duty | `duty` | Hours of the week in which one member of the team answers alarms. Not a `shift`, which belongs to a till |
| رابط الأهل | share link | `shareLink` | The page that follows one ride without the app (F009) |
| مكالمة نوينا | call | `call` | Over the internet, inside the app. An ordinary phone call is «مكالمة عادية» |
| محادثة | conversation | `conversation` | Messages between two sides: customer and captain about one ride, or one person and «فريق نوينا» |
| شكوى | complaint | `complaint` | Something about one ride that the team has to answer, with its number (RIDE-33) |
| غرض منسي | lost item | `lostItem` | What somebody left in the car |
| تقييم | rating | `rating` | Stars, words and tags that one side gives the other after a ride |
| خصم | discount | `discount` | An amount that lowers the cash of the next ride (MON-20). What a captain loses is «خُصم من رصيدك», `deduction` |
| تنبيه | warning | `warning` | Words from the team that somebody has to confirm with «قرأته» |
| إشارة | signal | `signal` | A pattern that a person should look at. Never a verdict (CAP-22) |

## Joining as a captain

| Arabic | English | In code | Meaning |
| --- | --- | --- | --- |
| طلب الانضمام | application | `application` | One request of one applicant to become a captain, from the first photograph to the decision |
| وثيقة | document | `document` | One paper of an applicant or captain, such as the driving licence, with all its pictures and its state |
| ورقة «لا حكم عليه» | criminal record | `criminalRecord` | The certificate CAP-1 asks for. Staff read «سجل عدلي» |
| المقابلة | interview | `interview` | The meeting at the office where the face is matched to the ID and the car is checked (CAP-2) |
| الاتفاق | agreement | `agreement` | The paper the captain signs at the interview (CAP-9). The car owner's paper is «موافقة صاحب السيارة», `ownerConsent` |
| التفعيل | activation | `activation` | The moment an applicant becomes a captain |
| الإيقاف | suspension | `suspension` | A captain gets no offers, for a written reason (CAP-20) |
| الاعتراض | appeal | `appeal` | What a suspended captain writes back, and the answer to it |

## Coach

| Arabic | English | In code | Meaning |
| --- | --- | --- | --- |
| بولمان، باص | coach | `coach` | The physical bus |
| الخط | line | `line` | A pair of cities with its stops |
| رحلة بولمان | departure | `departure` | One coach leaving on one line at one date and time |
| مخطط الباص | seat map | `seatMap` | The real layout of one coach |
| المقطع | segment | `segment` | The part of a line between two consecutive stops |
| إشغال المقعد | seat claim | `seatClaim` | What makes a seat not available on a departure and part of its line, in any state: held, sold, blocked and so on |
| الحجز المؤقت | hold | `hold` | A seat kept for minutes while the customer completes the booking |
| الحجز | booking | `booking` | One or more places taken under one reference |
| التذكرة | ticket | `ticket` | Proof of a paid seat, with a QR code |
| كشف الركاب | manifest | `manifest` | The list of passengers of a departure |
| الكراج | terminal | `terminal` | Where a company's coaches leave from. It belongs to the company, not to the city |
| حصة التطبيق | app allotment | `appAllotment` | The places the company lets the app sell (F051) |
| مقاعد الجهاز | device allotment | `deviceAllotment` | The seats one office device may sell while offline (F056) |

## Tourism and Umrah

| Arabic | English | In code | Meaning |
| --- | --- | --- | --- |
| رحلة سياحية، رحلة عمرة | travel trip | `travelTrip` | A dated package with its own seats, rooms and visas (F066) |
| عرض | travel offer | `travelOffer` | How a travel trip is presented and priced in the app (F029) |
| العربون | deposit | `deposit` | The first payment that confirms a place |
| الدفعات | instalments | `instalments` | Payments after the deposit, up to the final date |
| نوع الغرفة | room type | `roomType` | Quad (رباعية), triple (ثلاثية) or double (ثنائية) |
| توزيع الغرف | room allocation | `roomAllocation` | Who sleeps where in each city |
| حالة التأشيرة | visa status | `visaStatus` | The stage the visa has reached |
| عقد الموسم | season contract | `seasonContract` | The office's contract with a Saudi company for one Umrah season |
| الحرم | the Haram | `haram` | The mosque that hotel distances are measured to |

## Money

| Arabic | English | In code | Meaning |
| --- | --- | --- | --- |
| ليرة سورية (ل.س) | Syrian pound | `SYP` | The new pound; 1 new = 100 old |
| رصيد الكابتن | captain balance | `captainBalance` | Prepaid amount that commissions are deducted from |
| العمولة | commission | `commission` | Nawaina's share |
| الفترة المجانية | free period | `isWaived` | The time from the launch in which no commission is taken (CAP-11) |
| السقف | cap | `commissionCap` | The most a captain pays per ride, day or month. On the screens: «أعلى خصم» |
| الهامش | credit margin | `creditMargin` | How far below zero a captain may go before new cash rides pause. On the screens: «ينزل رصيده تحت الصفر حتى» |
| الصندوق | till | `till` | The cash an employee is responsible for |
| الوردية | shift | `shift` | The period between opening and closing a till |
| الوصل | receipt | `receipt` | Proof of one payment |
| الفاتورة | invoice | `invoice` | What a company owes Nawaina for a period |
| دفتر الحسابات | ledger | `ledger` | Every movement of money that concerns Nawaina, append-only (INV-4) |
| القيد | entry | `ledgerEntry` | One movement with all its lines, which add up to zero |
| السطر | line | `ledgerLine` | One amount on one account inside an entry |
| الإلغاء | reversal | `reversal` | The entry that takes an earlier one back in full. The captain reads it as «تصحيح» |
| التعديل اليدوي | manual adjustment | `manualAdjustment` | An amount the support team gives or takes by hand, with a reason (MON-15) |
| التسوية | settlement | `settlement` | A top-up agent hands over the cash it collected (MON-16). On the screens «تسليم» |
| الشحن | top-up | `topUp` | A captain pays cash at an agent and the balance rises by it (F044) |
| استعادة الرصيد | payout | `payout` | Nawaina gives a captain back in cash what they paid in (CAP-25) |
| تسليم نقدي | cash hand-over | `cashHandover` | Cash that passes between two people and counts when both have confirmed: a top-up, a settlement or a payout (MON-18) |
| حصة الوكيل | agent's share | `agentShare` | What Nawaina pays an agent for a top-up (MON-17) |
| بلاغ عدم الدفع | non-payment report | `nonPaymentReport` | A captain says that the customer paid less than the price (MON-19) |
