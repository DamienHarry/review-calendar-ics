# Why nine reviews do not fit in twelve places

[Run the demo](https://damienharry.github.io/review-calendar-ics/#balance) · [Example input](../examples/week.json) · [Certificate](../examples/proof.json)

All three topics start on February 27. Their first reviews are due February 28. Moving a review by one day is allowed, but it must follow the study date. February 29 is closed. This leaves only two places for three reviews. Any plan must miss at least one. The delivered schedule fits eight of nine, so exactly one is missing.

## From a plan to a graph

A request is a topic paired with a distinct positive day offset. Let its ideal date be `s + offset`, where `s` is the study day. A candidate day must fall within the planning period, strictly after `s` and within the allowed number of days from the ideal. Closed days are included with capacity zero. All arithmetic uses Gregorian calendar days.

Use a directed network with these integer capacities.

| Edge | Capacity |
| --- | ---: |
| Source → request | 1 |
| Request → allowed (topic, day) | number of requests + 1 |
| (Topic, day) → day | 1 |
| Day → sink | daily limit |

A unit path is one scheduled review. Integral capacities allow an integral maximum flow. The intermediate edge prevents two reviews of one topic on the same day, regardless of their offsets. A residual reverse edge can move an earlier choice to make room for another request.

## Read the certificate

After the final maximum flow, find every vertex still reachable from the source through positive residual capacity. Take the reachable requests as set S.

No request-to-pair edge can saturate. All of S's possible topic/date pairs are reachable. Conversely, a reachable pair was reached either directly from a request in S or by following a reverse edge from a date. In the second case the unit assigned through that pair has a reverse edge to its request, so that request also belongs to S.

For a date with `k` eligible topics from S and limit `c`, at most `min(k, c)` of those requests can fit. If the date is on the source side of the cut, it contributes `c`. If it is on the sink side, its reachable topic/date edges contribute `k`. A minimum cut chooses the smaller cost for each day. All requests outside S contribute one each through their source edges.

Therefore the total shortfall equals `size(S) − sum(min(k, c))`. The JSON lists the IDs in S, the contributing dates, topic counts and limits. You can verify this upper bound by counting. The schedule itself proves that many assignments are possible. A different solver could choose different pending items or a different valid certificate. A pending entry is one possible choice of what to defer.

## Select an assignment

1. Compute how many reviews fit at the requested flexibility.
2. Binary search for the smallest symmetric shift bound that reaches the same count. Feasibility is monotone as new dates become available.
3. Within that bound, minimize the sum of squared shifts. Charge each request edge its squared distance times `1 + n(n−1)/2` for `n` requests.
4. Give the day-to-sink unit edges consecutive costs 0, 1, 2, … so that `m` reviews sharing one day cost `m(m−1)/2`. This is a final tiebreaker because even placing every review on one day cannot outweigh one unit of the preceding objective.

Successive shortest paths use node potentials to keep reduced costs nonnegative. The limits on request count and flexibility keep the integer costs exactly representable. Within one topic, assigned days remain strictly ordered. If two reviews crossed, exchanging their dates would respect both equal-width windows, keep all daily loads and reduce the squared cost. The graph prohibits ties on the same day. When an earlier review cannot fit, a later review can still be placed.

## Compare two independent remedies

- **Add places** keeps the original date windows and zero-capacity dates. Additional unit edges on open days have a penalty greater than the maximum combined movement and pair cost. Solving for every request therefore minimizes the number of additional places first. The proposed limits only affect those dates. A fresh solve then optimizes the schedule under the new limits.
- **Widen the window** keeps every daily limit fixed and finds the smallest flexibility up to 14 days that places all reviews.

A remedy is shown only if it can place all reviews by itself. Neither option changes the study dates or the planning period. For a partial plan, inspect the later rounds before deciding what to postpone.

## Independent checks

The [Node tests](../balance.test.cjs) enumerate legal days and the pending choice on 450 instances. The [Python reference](../verify_flow.py) constructs an independent graph with separate slot vertices. It compares all four objectives against [NetworkX](https://github.com/networkx/networkx) on 360 generated plans. For every incomplete one it recalculates the date bound and checks the availability and size of both proposed changes.
