# RM-TL Dashboard Client Counts

Contract rechecked against deployed OpenAPI on 26 December 2026 and the supplied
backend reference (commit 2705454, testing).

## Counts and authorization

One shared POST `/v1/meetings/dashboard/summary` provides the two global counts:
`executiveSummary.totalClients` and `executiveSummary.totalLeads`. The existing
IST year-to-date date range is retained for those summary counts.
Counts are never computed from the current list page. The authenticated backend
limits the scope to active direct RM/SC reportees. Missing fields are errors,
not fabricated zeroes. Member role codes determine selected scope filters.

Converted Leads displays one overall count by summing
`clientMetrics.convertedStatusLeads` from the RM/SC reportees returned by the
member-performance endpoint. Selecting one RM or SC shows only that member's
count. Missing member counts are errors rather than partial totals or zeroes;
the card does not make additional date-filtered conversion requests.

## RM-TL business-generated data

The RM-TL Business Generated card and its SIP/Business trends reuse the RM/SC
verification rules. The frontend loads verified `businessGenerated=YES`
client-meeting records for each direct reportee from
`/v1/client-meetings/verification/search`, from 28 Nov 2026 through today.
Selecting one RM or SC loads only that member. The member records are cached by
account, reportee and date; team totals do not include partial results if any
reportee's data fails to load.

Only records assigned to the queried reportee, verified, marked business
generated and not `NOT_CONDUCTED` are counted. Duplicate meeting records are
deduplicated by meeting code. The WTD/YTD card sums all normalized business
items; its SIP and Lumpsum target amounts are calculated per reportee role and
then summed. SIP Trend is SIP/STP Start minus SIP/STP Stop. Business Generated
Trend is Lumpsum plus Broker change minus Redeem. Team monthly trends use these
same item-level formulas rather than the summary endpoint's business trend.

The Meeting Conducted Trend must show unique clients met per month, not total
meeting rows. The current `clientMeetingMonthlyTrend` is a total-meeting series.
The dashboard now reads the required
`combinedTeamClientMetrics.uniqueClientMeetingMonthlyTrend` series and does not
fall back to total meetings. Each `YYYY-MM` point should count distinct clients
with at least one conducted client meeting in that month; a client may count
again in a different month. Return zero-count months explicitly. This field is
not in the current OpenAPI contract, so the chart displays an unavailable state
until the backend provides it.

Not Met (8w) and Not Met (12w) use the summary endpoint's client-contact
recency aggregate with `notMetWeeks: 8` and `notMetWeeks: 12`, respectively.
The response's `combinedTeamClientMetrics.contactRecency.clientsNotMet` fills
each card. The client-directory drill-down uses `contactFilter: "NOT_MET"` with
the matching `notMetWeeks` value. Counts are never derived from prospect pages.
Met Last Week uses `combinedTeamClientMetrics.contactRecency.clientsMetLastWeek`
and opens the client directory with `contactFilter: "MET_LAST_WEEK"`. The
guessed Other Clients mapping remains unlinked until its own verified
client-contact integration step.

Client Contact Coverage requests only the selected Jan–Feb through Nov–Dec
period from the same summary endpoint. It reads total meetings from the
period's `clientMeetingMonthlyTrend`, overall met/not-met counts from
`contactRecency`, and unique physical/phone clients from mode-filtered
`contactRecency.clientsMet` (`PHYSICAL` and `PHONE`). Met/not-met and
mode-specific counts are displayed only when each response's `contactRecency`
echoes a range contained within the requested `fromDate`/`toDate`. The current
two-month period may use counts from its date-filtered request when the backend
omits the range echo. For older periods, missing or mismatched range metadata
keeps those counts unavailable rather than repeating current/all-year values;
the period's total meeting count can still be displayed from the monthly
trend. Loaded periods are cached by session, team selection and date; selecting
another period loads that period on demand.

## Lists

- Total Clients: POST `/v1/meetings/dashboard/clients` with JSON body pagination
  (`page`, `size=50`) and optional `search`. A selected member uses `rmId`/`scId`.
  Entire Team leaves member filtering to the authenticated backend.
- Total Prospects: POST `/v1/meetings/dashboard/prospects?page=...&size=50`,
  `bucket=ALL`, optional `keyword`, and RM/SC hierarchy filters in the JSON body.
- Both lists render the same SalesTaskCard and shared card-grid styles used by
  RM/SC lists. RM-TL cards use read-only detail actions; search is debounced and
  server-side. Pagination loads one page at a time.
- Directory fields include lastConductedMeetingDate, nextFollowupDate, current
  assignment, client status and origin. The contract does not provide mobile,
  location, remarks or meeting count on directory rows. No per-card profile
  requests or invented values are used. Empty contact actions are disabled.
- The 8-week and 12-week Not Met cards open the client directory with
  `contactFilter: "NOT_MET"` and the same threshold used for their count.

## Details

Client cards retain the numeric client ID and load only the selected client via
GET `/v1/meetings/dashboard/clients/{clientId}/360`. The existing RM/SC details UI
receives profile and client meeting history externally, bypassing legacy profile
and history fetches. Client identity is checked and authorization failures stay
visible; no alternate endpoint is used to bypass a denial. The view is read-only.
Prospect cards retain the existing prospect details flow. Returning from details
keeps the originating list and page mounted.

Automated checks cover scope, paging, search, races, errors, counts and shared UI.
Live authenticated RM-TL API results still need verification in the app.
