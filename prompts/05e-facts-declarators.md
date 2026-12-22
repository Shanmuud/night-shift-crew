A small, precise fix to the Scout facts in `src/workflows/scout-sweep.mjs` (`exportedNames` and
`candidateFacts`). Read them first.

The facts for `javascript:S6861` found no names for most Moment files, and the Scout then called
those issues "false positives" and marked them safe without evidence. Moment declares exported
bindings like this (`src/lib/units/day-of-week.js`), and SonarQube flags each declarator's line
(96, 98, 99, ...):

```js
var defaultLocaleWeekdays =
        'Sunday_Monday_Tuesday_Wednesday_Thursday_Friday_Saturday'.split('_'),
    defaultLocaleWeekdaysShort = 'Sun_Mon_Tue_Wed_Thu_Fri_Sat'.split('_'),
    defaultLocaleWeekdaysMin = 'Su_Mo_Tu_We_Th_Fr_Sa'.split('_'),
    defaultWeekdaysRegex = matchWord;

export {
    defaultLocaleWeekdays,
    ...
};
```

Fix:
1. For each issue line, take the declared name from the line itself: an optional `export`, an
   optional `var`, then an identifier followed by `=` (not `==`), allowing leading whitespace. That
   gives `defaultLocaleWeekdays` on line 96 and `defaultLocaleWeekdaysShort` on line 98. Keep the
   `export var a = 1, b = 2;` one-line case working too.
2. If no name can be found for an S6861 item, the facts say `exportedNames: [], namesUnknown: true`,
   and the Scout instructions say that S6861 items with unknown names are `attempt`, never `safe`.
3. Unit-test it with the snippet above (names found; `defaultWeekdaysRegex` reassigned elsewhere ->
   `reassigned: true`), the one-line export case, and the unknown case.

House rules: normal multi-line code, Prettier, small functions. Do not run
`scripts/pull-the-plug.mjs`. Finish by listing changes and the test result.
