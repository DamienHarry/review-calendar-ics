# Review Calendar

[Try the scheduling puzzle](https://damienharry.github.io/review-calendar-ics/#balance) · [简体中文](README.zh-CN.md) · [Single topic or performance](https://damienharry.github.io/review-calendar-ics/)

**Twelve free slots. Nine reviews. Why does one still not fit?** Give each topic a study date and a few review intervals. Review Calendar fits them around days off, explains the exact bottleneck and shows which changes would work. All computation stays on the device.

[![Three reviews need February 28 or 29. Leap day is blocked and February 28 has two places.](docs/week.png)](https://damienharry.github.io/review-calendar-ics/#balance)

## Reproduce the missing slot

Open the [demo](https://damienharry.github.io/review-calendar-ics/#balance) or save [index.html](index.html), open it locally and choose **Balance multiple topics**. No account, installation, tracking or external calendar access is needed.

1. Three subjects were studied on February 27, 2028. Days 1, 3 and 7 give nine targets. With February 29 off, six days each have two places. The first review of each topic must fall after its study date and within one day of February 28.
2. Click **Why this is the exact shortfall**. Only February 28 and 29 qualify, with room for two reviews in total. March 3 is empty but too late. The [date map](examples/proof.json) lists the affected reviews by number.
3. Choose **Add 1 on Feb 28**. All nine fit with two shifts. **Undo last change**, then **Allow ±2 days**. That fits all nine with four shifts and keeps every daily limit. Neither option opens the day off. Inspect shifted dates, then export a complete [example calendar](examples/adjusted.ics).

### Start from your study history

Use [Study Session Ledger](https://damienharry.github.io/study-session-ledger/#review) to select subjects and download `study-dates.json`. **Open JSON** accepts that [date list](examples/study-dates.json) or a saved [plan](examples/week.json). Never submit a full journal backup. The planner has no use for notes, minutes or record IDs.

You can also import completed steps from [FieldAtlas](https://damienharry.github.io/DamienHarry/demos/fieldatlas/#route). Mark the steps actually studied together and save their study date. Four steps on February 27, 2028 give 12 reviews under the defaults. All fit, with six moved by one day. The file uses step numbers so keep the checklist for your own reference.

Choose daily capacity, maximum movement, date range and days off. Dates are inclusive, every offset is relative to its own study date and the earliest legal review is the **following day**. Targets outside the period still count. The planner never schedules the same topic twice in one day. Select a day in the chart for a one-day limit. Explicit limits can reopen weekends. Change any input and recalculate before exporting.

### Bring days off from a calendar

Open [closed.ics](examples/closed.ics) next to **Days off**. Review the proposed dates and apply them explicitly. Ordinary all-day events block the period from start through the day before the exclusive end. Events without an end occupy one day. Whole-day or whole-week durations also work.

- The preview counts timed, cancelled and out-of-range events. Timed appointments have no effect on this all-day planner. Events marked free are excluded unless selected. Dates are combined even when events overlap.
- Use a UTF-8 iCalendar 2.0 snapshot with individual all-day events. Expand recurring all-day events first. Overlapping revisions of the same all-day UID, inconsistent date fields and unsupported calendar methods cause an error. No attachments, alarms or URLs are opened.
- Files stay in memory. Reloading discards the plan. **Save plan JSON** retains study dates, limits and days off. It uses aliases by default. Enable names to keep the labels you typed. The date map has dates and topic numbers. Counts omit both dates and names. Any of these files can reveal something about your routine.

The multi-topic calendar uses opaque event IDs. It exports only complete schedules, as all-day entries marked free. It has no reminders. Repeated exports from one unchanged page reuse IDs. A recalculation, another CLI run or a reload makes a new batch. Calendar clients handle repeated imports differently. Check a separate calendar before reimporting. The original single-topic mode has different UID rules, described below.

## Command line

Node.js 22.12+ with no runtime packages. The first command deliberately reports a shortage and exits 1.

```sh
node balance.cjs examples/week.json --format counts --check
node balance.cjs examples/week.json --adjust slots --format ics -o reviews.ics
node balance.cjs examples/week.json --adjust days --format plan -o wider.json
node balance.cjs examples/study-dates.json --off examples/closed.ics
```

The default `audit` prints the date map. Use `--names` with `plan` or `ics` to include topic labels, `--zh` for Chinese output labels and `--include-free` with `--off` to include transparent events. The CLI applies the requested day-off import and prints only counts to standard error. `-o` creates a new file and refuses to overwrite. A valid report exits 0 unless `--check` finds a shortage. Input errors and attempts to export an incomplete calendar exit 2.

## What the result guarantees

The planner maximizes reviews placed, then minimizes the largest absolute shift, the sum of squared day shifts and finally the number of review pairs sharing a day. It returns one optimum when several tie. You choose the intervals. The tool does not predict memory retention or study duration.

A flow network links each request to its allowed topic/date pairs and then to dates with daily capacities. A minimum cut identifies requests that cannot all fit. For each candidate date, at most the smaller of its limit and the number of eligible topics can be placed. Subtract those usable places from the size of the identified group to reproduce the exact shortfall. [How it works](docs/method.md) explains the proof and both adjustments.

A plan supports 1–24 different topics, 1–12 distinct offsets of 1–365 days, up to 180 reviews, 1–366 calendar days and up to 14 days of flexibility each way. Limits are 1–24 per day, with zero allowed on specific dates. Input files are limited to 256 KiB of JSON or 2 MiB of ICS with 5,000 events. Plan files use four-digit Gregorian years and whole numbers.

## Original single-topic planner

### Try a leap year

Choose `2028-02-28`, enter `1, 3, 7`, and build the plan. The review dates are February 29, March 2, and March 6. The arrows change the visible month. Offsets are always measured from the study date. Duplicate offsets are folded into a single event.

Import the exported `.ics` into a calendar that supports iCalendar. Events are all-day dates with an exclusive next-day end. The same topic, date and offset generate a stable event ID. Import behavior for repeated files depends on your calendar application.

### Find a date that works

1. Choose **Before performance**, set the date to `2028-03-01` and enter intervals `0, 1, 7`.
2. Expand **Check days off**, enter `2028-02-29, 2028-02-24` and build the plan. The final rehearsal lands on leap day. Moving the performance ahead by just one day would put another rehearsal on February 24.
3. Choose **2028-03-03 (+2 d)** to move every slot together. The revised dates are February 25, March 2 and March 3. Download both versions separately to compare them with [Rehearsal Delta](https://github.com/DamienHarry/rehearsal-delta).

The planner checks up to 250 unavailable dates and optionally skips weekends when proposing dates. It tests whole-plan shifts of one to fourteen calendar days in either direction, preferring smaller shifts and later dates on a tie. It displays at most four alternatives. Only scheduled dates are checked. Include `0` to check the reference date.

Nothing moves until you choose a suggestion. An export includes every listed slot, even a conflict. Unavailable dates and preferences are excluded. **The topic is visible in the event summary and encoded reversibly in the UID.** Review calendar files before sharing them.

**排除不可用日期**　输入不便安排的日期，可选避开周末。生成计划后，工具会在前后 14 天内寻找能保持所有间隔不变的新基准日。点击建议才会改期。若基准日也要参与检查，请在间隔中加入 `0`。导出包含计划内全部日期和主题，请避免公开私人日历。

### Count back from opening night

Choose **Before performance** and use the date field for the performance. Intervals `0, 1, 7` create opening night and rehearsals one and seven days before it. The month view, ordered list and exported all-day calendar use the same dates. Forward review plans remain the default.

## Verification

```sh
node build.cjs --check
node --test balance.test.cjs calendar.test.cjs
```

Edit the files under `src/` and rebuild the standalone page with `node build.cjs`. Tests compare 450 small plans with full enumeration, cover maximum-size calendars, and check the original planner against 150 searches. For an independent check, run `python verify_flow.py` in a separate Python 3.12 environment with NetworkX 3.7. It compares 360 plans with NetworkX's flow and network simplex solvers. The optional `browser_test.py` uses Python Playwright with Chromium by default. Use `TEST_ENGINE=firefox` or `TEST_ENGINE=webkit` to change engines.

For an issue, share a synthetic plan, expected dates, actual result and browser. Please leave out personal calendars.

## License

[MIT](./LICENSE).
