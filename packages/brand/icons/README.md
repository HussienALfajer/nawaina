# Icons

Each file is named after what it means, not what it shows, so that a drawing can change without touching a screen. Only icons that a piece, a place type or a screen uses are here. `pnpm generate --only look` turns them into shapes for the web and for Flutter.

## From Solar

| File | In Solar | Used for |
| --- | --- | --- |
| `forward.svg` | `arrow-left-linear` | The circle of a button and of the pull. It points left, the way Arabic goes on |
| `information.svg` | `info-circle-linear` | A notice that informs |
| `success.svg` | `check-circle-linear` | A notice that something worked |
| `attention.svg` | `danger-square-linear` | A notice that warns. Another shape than an error, so that they are told apart without colour |
| `warning.svg` | `danger-triangle-linear` | A notice of an error, a wrong field, and what could not be opened |
| `coach.svg` | `bus-linear` | Coach seats, chosen too |
| `airport.svg` | `airplane-linear` | Place: airport |
| `public-office.svg` | `bank-linear` | Place: public office |
| `university.svg` | `square-academic-cap-linear` | Place: university |
| `school.svg` | `backpack-linear` | Place: school |
| `hospital.svg` | `hospital-linear` | Place: hospital |
| `pharmacy.svg` | `jar-of-pills-linear` | Place: pharmacy |
| `park.svg` | `tree-linear` | Place: park |
| `market.svg` | `shop-linear` | Place: market |
| `restaurant.svg` | `chef-hat-linear` | Place: restaurant |
| `hotel.svg` | `bed-linear` | Place: hotel |
| `street.svg` | `signpost-linear` | Place: street |
| `place.svg` | `map-point-linear` | A place of an unknown type, and the end of the pull |
| `check.svg` | `check-linear` | The tick of a chosen card |
| `close.svg` | `close-linear` | Close, clear, and a seat that is not sold here |
| `offline.svg` | `wi-fi-off-linear` | Everything without internet |
| `share.svg` | `share-linear` | A customer lets the family follow the ride |
| `call.svg` | `phone-rounded-linear` | The button that calls |
| `search.svg` | `magnifier-linear` | The field that searches |
| `home.svg` | `home-2-linear` | Tab |
| `tickets.svg` | `ticket-linear` | Tab, and "no tickets" |
| `messages.svg` | `chat-round-line-linear` | Tab, and "no messages" |
| `account.svg` | `user-rounded-linear` | Tab |
| `cash.svg` | `banknote-linear` | Paying in cash |
| `time.svg` | `clock-circle-linear` | A seat that is held; the time |
| `emergency.svg` | `siren-rounded-linear` | Emergency |
| `copy.svg` | `copy-linear` | Admin panel: copy the paper codes |
| `download.svg` | `download-minimalistic-linear` | Admin panel: the paper codes as a file |
| `camera.svg` | `camera-linear` | Photographs a paper: admin panel (S-016) and captain app (S-017) |
| `gallery.svg` | `gallery-linear` | Captain app: a picture that the person already has (S-017) |
| `document.svg` | `document-text-linear` | A paper: admin panel (S-016) and captain app (S-017) |
| `team.svg` | `users-group-rounded-linear` | Admin panel: the team (S-016) |

They are [Solar by 480 Design](https://www.figma.com/community/file/1166831539721848736), under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), taken from `@iconify-json/solar` 1.2.18 on 2026-12-25 and 2026-12-26. Changed: their colours, and all lines of an icon are one path. An icon of which one is chosen has the area from its `-bold-duotone` drawing as a yellow layer. The authors also ask not to sell the set, pass it on under another name or build templates from it without asking.

## Our own

Solar has none that is right for Syria. They keep its square of 24 and its line of 1.5. The owner approved castle, mosque, church and Umrah on 2026-12-26 (S-007), the others with the drawing of the pieces (D-023).

| File | Used for |
| --- | --- |
| `taxi.svg` | Taxi |
| `delete.svg` | Both apps: delete the account (S-027) |
| `seat.svg` | A seat |
| `tour.svg` | Tours |
| `umrah.svg` | Umrah |
| `captain.svg` | The captain |
| `landmark.svg` | Place: castle or monument |
| `mosque.svg` | Place: mosque |
| `church.svg` | Place: church |
| `man.svg` | The mark on a seat taken by a man (D-023) |
| `woman.svg` | The mark on a seat taken by a woman (D-023) |
| `log.svg`, `more.svg` | Admin panel: the log, and all pages on a phone (D-054) |
| `price.svg`, `zone.svg`, `settings.svg` | Admin panel: prices, the border of the city, settings (D-054) |
| `rides.svg`, `show.svg` | Admin panel: the rides, and showing a hidden phone number (D-054) |
| `plus.svg`, `minus.svg` | A map: closer and further away |
| `day.svg`, `night.svg` | Admin panel: turn it light or dark (D-054) |
| `calendar.svg`, `onward.svg` | Apps: the date of birth, and a line that opens something (D-052) |
| `erase.svg` | Apps: takes back a digit of the code. Drawn with S-009 in place of a letter that the font lacks |
| `battery.svg`, `bell.svg` | Captain app: what the phone has to allow. Made for the drawing of the captain app (S-014) |
| `whole-way.svg`, `my-car-here.svg` | Captain app: the map shows the whole way, or follows the car. From the same drawing |
| `wallet.svg` | The balance of a captain, and money in the admin panel (S-020). From the drawing of the money |
| `star.svg` | Apps: how a ride was, and the average beside a name (S-024). From the drawing of the captain app |
| `discount.svg` | Apps: a discount on the next ride (S-026). From the drawing of the complaints |
| `microphone.svg`, `microphone-off.svg` | A call: one's own voice, heard and muted (S-025). From the drawing of the calls |
| `leave.svg` | Admin panel: sign out. Not in the drawing; made with S-008 |

## The layers of a file

| In the file | What it is |
| --- | --- |
| A path with `stroke` | The lines |
| `class="solid"` | What is filled in the colour of the lines |
| `class="chosen"` | The yellow area that rises when the icon is chosen |

[CREDIT.ar.txt](CREDIT.ar.txt) is the sentence people read. Every application contains it.
