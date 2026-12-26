# Feature catalogue

The 144 features the owner approved on 2026-12-24, in English, with stable IDs. The approved wording is the Arabic one: [approved-features.ar.md](approved-features.ar.md), where row `n` is feature `Fnnn` here. When the two differ, the Arabic text wins.

- IDs never change and are never reused. Specs, slices, commits and tests cite them.
- This file says what was approved, not what is built. Build status is in [roadmap.md](../roadmap.md) only.
- Adding, dropping or changing a feature is an owner decision: record it in [decisions.md](../decisions.md), then add a note here. The Arabic source stays as approved.
- `node scripts/check.mjs` fails if an ID is missing here or is not placed in exactly one roadmap phase.

Stages: **Basic** F001–F082 (82) · **Second stage** F083–F118 (36) · **Creative** F119–F144 (26).

## Basic: customer app, taxi

| ID | Feature | What it does |
| --- | --- | --- |
| F001 | Phone sign-in | Accepts Syrian and Turkish numbers; one verification message per device. Since D-050: numbers of every country |
| F002 | Set the location | Map pin, search by landmark name, and a written note to the captain |
| F003 | Locked price | Final price in Syrian pounds before ordering; changes only for a new destination, an added stop or a long wait |
| F004 | Vehicle type | Yellow taxi or licensed private car |
| F005 | Azaz–Aleppo ride | Whole car for families and travellers with luggage at a published price, with pickup points such as Bab al-Salama and Aleppo airport |
| F006 | Captain card | Name, photo, vehicle type, plate and rating |
| F007 | Live tracking | Car position and arrival time; tracking resumes by itself after a network drop |
| F008 | Ride start code | Four digits that prove the customer got into the right car |
| F009 | Share the ride | A link the family follows without installing the app |
| F010 | Emergency button | Quick call to the police, and the location sent to a support team on duty 24 hours |
| F011 | Call and chat | Inside the app, with ready messages such as «وصلت» |
| F012 | Cash payment | The captain records the amount received and it appears on the customer's receipt |
| F013 | Clear cancellation | When it is free, and when a penalty is recorded on the next ride |
| F014 | No car available | An explicit answer within a short time, with the choice to try later or call |
| F015 | Order by phone call | An agent enters the order in the same system, for people without a smartphone or internet |
| F016 | Rating and complaint | Mutual rating; a complaint tied to one ride, with a follow-up number |
| F017 | History and receipt | All past rides, and reorder with one tap |
| F018 | Delete account | From inside the app |
| F019 | Light on the network | Small size, cached maps, and an order that is resent automatically |

## Basic: customer app, coach (بولمان)

| ID | Feature | What it does |
| --- | --- | --- |
| F020 | Search and compare | Companies on the same line by price, time, coach type and rating |
| F021 | Real seat map | The seats as they are in the coach, with the door, the last row and the seat count |
| F022 | Choose seats | Tap a seat; several seats in one booking |
| F023 | Temporary hold | A visible countdown keeps the seat while details are completed |
| F024 | Women's and men's seats | Icon and text as well as colour, and a warning before confirming, by company policy |
| F025 | Payment | At the office before a clear deadline, or a transfer to the company's account that a clerk confirms |
| F026 | Ticket | Issued after payment is confirmed, with a QR code that works offline, the terminal, the time and the seat |
| F027 | Cancellation terms | Shown in hours and amounts before paying |
| F028 | Notifications | A reminder before departure, and notice of a delay or a coach change |

## Basic: customer app, tourism and Umrah

| ID | Feature | What it does |
| --- | --- | --- |
| F029 | Offers with mandatory fields | Date, departure city, hotel, its distance from the Haram and what the price includes |
| F030 | Price by room | Quad, triple and double; children by age |
| F031 | Compare three offers | On the same room type, so the comparison is fair |
| F032 | Licence badge | Licence number, type and the date it was last verified |
| F033 | Place hold with a deadline | 24 to 72 hours to visit the office and pay |
| F034 | In-app receipt | Every payment with its date, amount and who received it |
| F035 | Booking status page | Documents, hotel, visa, remaining amount and travel date |
| F036 | Hajj page | Official information only, with a warning about brokers |

## Basic: captain app

| ID | Feature | What it does |
| --- | --- | --- |
| F037 | Registration and documents | ID, driving licence, recent criminal-record certificate, vehicle papers and photos, with application status |
| F038 | Clear offer before accepting | Destination, fare, distance to the customer and payment method |
| F039 | Large Arabic text | Area names in Arabic |
| F040 | Pickup distance limit | No very distant requests reach the captain, and refusing never lowers their score |
| F041 | Navigation | Route to the customer, then to the destination; the map stays available on a weak network |
| F042 | Waiting timer | Starts on actual arrival; after the free minutes waiting is charged at a published rate |
| F043 | Balance and commission statement | What was deducted from each ride and how much is left until the cap |
| F044 | Cash top-up | At a local agent using the captain's number, with an instant notification |
| F045 | Earnings | Day, week and month, and the number of rides |
| F046 | Captain protection | Emergency button, the customer's earlier rating, and refusing dangerous areas without penalty |
| F047 | Appeal | Every suspension has a written reason and a reply from a person within 48 hours |

## Basic: office system, shared by all companies

| ID | Feature | What it does |
| --- | --- | --- |
| F048 | Counter sale | One screen to pick the place, enter the name, take the payment and print |
| F049 | Phone booking | With a payment deadline that cancels it automatically, unless the customer has paid and waits for a clerk to confirm |
| F050 | One record with the app | Every booking appears to everyone at once |
| F051 | App allotment | The company sets how many seats or places the app may sell |
| F052 | Staff and permissions | Owner, manager, seller and accountant; each sees what they should |
| F053 | Till close | What each employee took in their shift, and the difference if any |
| F054 | Change log | Who sold, cancelled or changed a price, and when |
| F055 | Cancel and refund | By the company's terms; change the seat or the passenger's name |
| F056 | Work offline | Sell from seats set aside for the device, then upload automatically when the network returns |
| F057 | Daily reports | Sales by departure, employee and sales channel |
| F058 | Data export | An Excel file at any time |

## Basic: office system, coach

| ID | Feature | What it does |
| --- | --- | --- |
| F059 | Seat map editor | Templates for 45, 35 and 30 seats, adjustable per coach |
| F060 | Recurring schedule | Daily or weekly departures created automatically |
| F061 | Price per departure | Changed in seconds, because fares follow the diesel price |
| F062 | Boarding and drop-off points | The terminal and stops on the way, set per company |
| F063 | Block seats | With a reason, a name and an expiry date |
| F064 | Passenger manifest | Ready to print; the driver checks tickets against it at boarding |
| F065 | Change the coach | Move passengers to another seat map and notify anyone whose seat changed |

## Basic: office system, tourism and Umrah

| ID | Feature | What it does |
| --- | --- | --- |
| F066 | Dated trips | Each with its own seats, rooms, visas and minimum number to run |
| F067 | Price table | Room type with age and hotel level |
| F068 | Traveller file | Passport and its validity, family relationship, and a warning before expiry |
| F069 | Deposit and payments | Receipts, final payment date and a list of late payers |
| F070 | Room allocation | In each city, separating men and women, with family rooms |
| F071 | Visa status | Clear stages that the customer sees too |
| F072 | Import from Excel | Enter the traveller list in one go |

## Basic: admin panel

| ID | Feature | What it does |
| --- | --- | --- |
| F073 | Approve captains | Document review, an interview that matches the face to the ID, a vehicle check before activation, and licence and insurance expiry alerts |
| F074 | Approve companies | Licence, contract and verification date, with an automatic stop on expiry |
| F075 | Live map | Rides, available cars and emergencies |
| F076 | Phone agent screen | Enter a caller's order and send it to captains |
| F077 | Tariff editor | By city, hour and vehicle type, in rounded amounts |
| F078 | Commissions and invoices | The captain's rate and caps, each company's invoice, and an alert when a booking is cancelled and sold again to the same person |
| F079 | Complaints | The ride's route, chat and amount on one page |
| F080 | Landmark editor | Correct the names of Azaz and Aleppo and the pickup points |
| F081 | Fraud prevention | Detect duplicate accounts, fake locations and repeated cancellations |
| F082 | Team permissions | Who sees passports and who changes prices, with a full log |

## Second stage: customer

| ID | Feature | What it does |
| --- | --- | --- |
| F083 | Seat in a shared car | Azaz–Aleppo at a price per seat and a published time, after the governorate approves |
| F084 | Book ahead | A taxi at a set time for the airport, the crossing or the doctor |
| F085 | Several stops | Set several stops before ordering at one price; the basic stage allows one added stop |
| F086 | Order for someone else | A car for your mother; the link reaches both of you |
| F087 | Women's option | A verified woman captain; the order never moves to a man without consent |
| F088 | Monthly subscription | Students and employees on a fixed route |
| F089 | School transport | A fixed driver, with notices to the family at pickup and drop-off |
| F090 | Change credit | The remainder is deducted from the next ride, after legal advice |
| F091 | Sham Cash and Syriatel Cash | By transaction number first, then an official connection once licensing is complete |
| F092 | Coach tracking | The coach's position and arrival time for the person waiting at the other end |
| F093 | Change the date | From the app, by the company's terms |
| F094 | Instalments and reminders | For Umrah and tours, with a visible final date |
| F095 | Hotels, flights and visas | A request that a licensed office prices and confirms |
| F096 | Send a parcel | Within the city by taxi, with a code the recipient gives to receive it |
| F097 | Occasion cars and vans | Weddings, family trips and groups |
| F098 | Loyalty and discounts | The price after the discount shows before ordering |
| F099 | Order by WhatsApp | Received by the phone agent in the same system |
| F100 | Languages | Kurdish, Turkish and English |

## Second stage: captain

| ID | Feature | What it does |
| --- | --- | --- |
| F101 | Choose a payment plan | Commission with a cap, or a daily or weekly pass, showing which costs the captain less |
| F102 | Way home | Requests towards the captain's home only |
| F103 | Demand map | Active areas by hour |
| F104 | Captain levels | Priority in requests and support by commitment |
| F105 | Non-payment cover | Credit when the customer does not show up or refuses to pay |
| F106 | Face check | A random photo to stop account renting, after legal advice |
| F107 | Mutual block | Never match a captain and a customer when either asked not to be matched again |
| F108 | Fatigue alert | A reminder to rest after long hours |

## Second stage: companies

| ID | Feature | What it does |
| --- | --- | --- |
| F109 | Coach driver app | Scan tickets offline, the manifest and the coach's position |
| F110 | Branches and agents | A till for each branch; a balance and commission for each agent |
| F111 | Sell part of the route | An Aleppo–Homs seat is sold again from Homs to Damascus |
| F112 | Freight and parcels | Receipt, code and tracking for parcels on the coach |
| F113 | Profit per trip | Sales minus diesel, hotel and visas |
| F114 | Group leader | An app with the list of pilgrims, rooms and numbers |
| F115 | Passport reading | Enter the data from its photo instead of typing |
| F116 | Company and hotel accounts | Order taxis for guests and employees with a monthly invoice |
| F117 | System integration | Connect Nawaina to the company's own software where it has one |
| F118 | Settlement | A weekly statement of what each party is owed |

## Creative: connecting the services

| ID | Feature | What it does |
| --- | --- | --- |
| F119 | Door to door | Taxi, coach, then taxi in one booking; if the coach is late, the second taxi's time moves by itself |
| F120 | Smart office ticket | A code on the paper ticket opens coach tracking and an arrival taxi booking |
| F121 | Catch-your-coach guarantee | If the app's taxi is late, the passenger gets a seat on the next departure, by agreement with the company |
| F122 | Parcel door to door | A taxi collects, a coach carries and a taxi delivers, with a code at each stage |

## Creative: for Azaz and Aleppo

| ID | Feature | What it does |
| --- | --- | --- |
| F123 | Crossing mode | Bab al-Salama hours, a closure alert and a car waiting after the crossing |
| F124 | Map with the locals' names | Captains add landmarks with a photo and earn points after review |
| F125 | Voice pickup note | The customer records «أمام الفرن جانب الجامع» and the captain hears it |
| F126 | Discounted return ride | A captain returning empty from Aleppo offers the whole car for less, or single seats after the governorate approves |
| F127 | Expatriate booking for family | Someone abroad signs in with a foreign number, orders a car or a seat for their parents and follows it; the parents pay cash |

## Creative: trust and price

| ID | Feature | What it does |
| --- | --- | --- |
| F128 | Price guarantee | If the customer paid more than shown, outside the announced cases, one tap complains and the difference becomes a discount on the next ride. It is deducted from the captain at fault and credited to the next ride's captain |
| F129 | Price honesty score | The share of a captain's rides or an office's trips that ended at the announced price |
| F130 | Frozen offer | A copy of the Umrah terms saved at booking, which the office cannot edit |
| F131 | Live licence badge | It disappears with the offer as soon as the licence or the season contract expires |
| F132 | The real coach | A photo of that very coach, its seat map and its equipment, instead of the word VIP |

## Creative: Umrah and tourism

| ID | Feature | What it does |
| --- | --- | --- |
| F133 | Room map | The pilgrim picks a bed or a family room as they pick a coach seat |
| F134 | Family page | A link showing the stage, the hotel and the return date |
| F135 | Offline pilgrim guide | Rites, numbers, a hotel map and an identity card with a code |
| F136 | Design your trip | A family sets the destination and budget, and licensed offices make offers |
| F137 | Trip fill counter | «بقي 6 أشخاص لتنطلق الرحلة»; if it does not fill, the office refunds within the days the contract sets and the app follows it up |

## Creative: captains and companies

| ID | Feature | What it does |
| --- | --- | --- |
| F138 | Spoken offer | The app reads the destination and fare aloud; accept with one large button |
| F139 | Captain rescue | In danger the location goes to the support team, who call the police; nearby captains are warned to avoid the place |
| F140 | What-if statement | Shows the captain what they would have paid on another plan, or at a competitor's rate once verified |
| F141 | Owner's phone dashboard | The company owner sees seats and the till from home |
| F142 | Season alert | Suggests an extra departure when holiday or university departures near capacity |
| F143 | Smart waiting list | When a seat frees up on a full departure, it is offered to the first person waiting for a few minutes |
| F144 | Smart seating | Keeps a family together and suggests a seat beside a woman to a woman travelling alone |

## Outside the approved list

Not to be built unless the owner decides otherwise: coaches owned by the platform, food and supermarket delivery, surge pricing, a wallet that holds customers' money, and Hajj booking. The reasons are at the end of the [Arabic source](approved-features.ar.md); the rules that enforce them are in [domain/README.md](../domain/README.md).
