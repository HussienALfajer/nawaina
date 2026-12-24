# The logo

Every form of Nawaina's logo. The rules for using it are in [brand.md](../../docs/product/brand.md); this page says which file to take.

The repository is public so that it can be read. That gives nobody the right to use the name نوينا or this logo.

## Which shape

| Shape | | Use it for |
| --- | --- | --- |
| `horizontal` | <img src="logo/ready/nawaina-horizontal-black-on-yellow.png" width="220" alt="نوينا"> | The first choice: signs, pages, presentations. 3 cm or 120 px wide and more |
| `stacked` | <img src="logo/ready/nawaina-stacked-black-on-white.png" width="130" alt="نوينا"> | Tall, narrow places: the cover of an Umrah file, the stub of a ticket |
| `small` | <img src="logo/ready/nawaina-small-yellow-on-black.png" width="180" alt="نوينا"> | Narrower than 3 cm or 120 px: a captain's card. Without the Latin letters, which would be too small to read |
| `symbol` | <img src="logo/ready/nawaina-symbol-black-on-yellow.png" width="130" alt="نوينا"> | Where the name is written nearby |
| `name` | <img src="logo/ready/nawaina-name-black-on-white.png" width="150" alt="نوينا"> | Where the symbol stands apart from it, as on two doors of a taxi |
| `slogan` | <img src="logo/ready/nawaina-slogan-black-on-yellow.png" width="220" alt="نوينا… ووصلنا"> | Advertisements. Away from the logo, because it contains the name |
| `profile` | <img src="logo/png/nawaina-profile-yellow.png" width="110" alt="نوينا"> <img src="logo/png/nawaina-profile-umrah.png" width="110" alt="نوينا"> | Accounts on WhatsApp and Facebook: `yellow`, `black`, and `umrah` in white |
| `sticker` | <img src="logo/png/nawaina-sticker.png" width="150" alt="نوينا"> | A coach, near the front door |

## Which file

| Folder | Holds | For |
| --- | --- | --- |
| `logo/ready/` | PNG with its background and the free space around it, `nawaina-<shape>-<ink>-on-<ground>.png` | Sending, documents, posts |
| `logo/svg/` | Drawings without a background, in `black`, `yellow` and `white` | Applications, print shops, designers |
| `logo/png/` | The same drawings as PNG | Programs that cannot open SVG |
| `logo/film/` | The film of 15 seconds, and the calm one for Umrah | Posts, the start of a presentation |

Black on yellow, black on white and yellow on black are decided (D-017). White on black is a proposal. Yellow on white does not exist here, because it cannot be read.

In the web applications: `import logo from '@nawaina/brand/logo/svg/nawaina-horizontal-black.svg'`, after adding `@nawaina/brand` to their dependencies. How the mobile apps load it is decided with the design system. The app icons for the stores are step 4 of M0.3 and are not here.

## Changing it

The six files `logo/svg/nawaina-<shape>-black.svg` are the source. `pnpm --filter @nawaina/brand draw` makes all the others from them, except the films. Never edit those by hand: the tests compare them.

The shapes are the owner's (D-017), and a test holds them as approved. A new shape needs the owner's words first; then record the decision, and change the value in `test/logo.test.ts`.
