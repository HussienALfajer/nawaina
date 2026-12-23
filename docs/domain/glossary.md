# Glossary

One word per concept, everywhere: specs, code, database, API and screens. The Arabic column is the word users see. When a new concept appears in a spec, add it here first.

"Trip" is not a term in this project, because it could mean any of three things. Say **ride**, **departure** or **travel trip**.

## People and organisations

| Arabic | English | In code | Meaning |
| --- | --- | --- | --- |
| الزبون | customer | `customer` | The person who orders or books. May order for someone else |
| الراكب | passenger | `passenger` | The person who travels; one booking can have several |
| الكابتن | captain | `captain` | A driver who owns their car and pays Nawaina a commission (D-002) |
| الشركة | company | `company` | A contracted coach, travel or Umrah business. The tenant of the office system |
| المكتب | office | `office` | A place where a company sells. A company has one or more (branches in F110) |
| الموظف | employee | `employee` | Someone who works in the office system: owner, manager, seller or accountant |
| موظف الهاتف | phone agent | `phoneAgent` | Nawaina staff who enter phone orders (F015, F076) |
| فريق الدعم | support team | `support` | Nawaina staff on duty for emergencies and complaints |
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
| نقطة الالتقاء | pickup point | `pickup` | Where the captain meets the customer |
| معلم | landmark | `landmark` | A named place people actually use, such as a mosque or a roundabout |
| رمز البدء | start code | `startCode` | The four digits that start the ride (F008) |
| الانتظار | waiting | `waiting` | Time after actual arrival, free at first, then charged |
| الغرامة | penalty | `penalty` | An amount recorded on the customer's next ride (F013) |

## Coach

| Arabic | English | In code | Meaning |
| --- | --- | --- | --- |
| بولمان، باص | coach | `coach` | The physical bus |
| الخط | line | `line` | A pair of cities with its stops |
| رحلة بولمان | departure | `departure` | One coach leaving on one line at one date and time |
| مخطط الباص | seat map | `seatMap` | The real layout of one coach |
| المقطع | segment | `segment` | The part of a line between two consecutive stops |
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
| السقف | cap | `commissionCap` | The most a captain pays per ride, day or month |
| الهامش | credit margin | `creditMargin` | How far below zero a captain may go before new cash rides pause |
| الصندوق | till | `till` | The cash an employee is responsible for |
| الوردية | shift | `shift` | The period between opening and closing a till |
| الوصل | receipt | `receipt` | Proof of one payment |
| الفاتورة | invoice | `invoice` | What a company owes Nawaina for a period |
