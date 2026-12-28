# @raillineage/utils

Helpers about nothing in rail, each written once and used by more than one package: the bottom
of the stack, depending on nothing (`../../ARCHITECTURE.md`). A helper that a second package needs moves
here; it is never copied.

```text
src/
├── date.utils.ts         ISO dates and timestamps, DAY_MS, YEAR_MS, yearOf, endOfYear, decadeOf; date.types.ts, IsoDate
├── geometry.utils.ts     offsetKm, distanceKm, boundsOf, sliceAlong and pointAt, a polyline read from either end (sliceFrom, pointFrom), Web Mercator; geometry.types.ts, LngLat, Bounds and MeasuredPolyline
├── number.utils.ts       clamp
├── color.utils.ts        channelsOf; inkOn: the ink that reads on a colour, by its luminance (the map's ‖ bars, a caption's badge)
├── collection.utils.ts   pushTo: a list per key
└── required.utils.ts     required: a lookup that fails loudly
```
