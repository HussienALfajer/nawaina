# Alexandria

The one typeface of Nawaina (D-018), under the SIL Open Font License 1.1: [OFL.txt](OFL.txt) goes wherever the font goes.

| File | For |
| --- | --- |
| `Alexandria.ttf` | The mobile apps. Unchanged from [Google Fonts](https://github.com/google/fonts/tree/main/ofl/alexandria), `Alexandria[wght].ttf` (Git object `2c6c226d`), taken on 2026-12-24 |
| `Alexandria.woff2` | The web: 31 KB instead of 126. Arabic and Latin letters, weights 400 to 700 only |

The web version is made with [fontTools](https://github.com/fonttools/fonttools) 4.62.1 and Brotli. Only a new version of the font or another weight needs that again:

```sh
fonttools varLib.instancer Alexandria.ttf wght=400:700 -o small.ttf
pyftsubset small.ttf --layout-features+=tnum,lnum --flavor=woff2 --output-file=Alexandria.woff2 \
  --unicodes=U+0020-007E,U+00A0,U+00AB,U+00B7,U+00BB,U+00D7,U+0600-06FF,U+200C-200F,U+2013,U+2014,U+2018-201D,U+2022,U+2026,U+2066-2069
```
