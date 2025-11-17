# Earnings Calculation

## Overview

The earnings calculation system supports multiple payment models: flat fees (time-based or per-video), CPM (cost per mille) rates, and combinations thereof. The system calculates earnings based on contract terms, video performance, and timing constraints.

## Earnings Components

Total earnings consist of three components:

1. **`earningsFlatFee`** - Base pay (e.g., $50/month)
2. **`earningsPerVideoBonus`** - Fixed amount per approved video
3. **`earningsCPM`** - Performance-based earnings from views

```typescript
// From convex/helpers.ts
export function calculateEarningsForContract(
  contract: Doc<"creatorContracts">,
  videos: Doc<"contractVideos">[],
) {
  return {
    earningsFlatFee, // Base pay
    earningsPerVideoBonus, // Per-video bonus
    earningsCPM, // CPM earnings
  };
}
```

## Contract Structure

Contracts define payment terms in the `creatorContracts` table:

```typescript
// From convex/schema.ts
creatorContracts: defineTable({
  // Flat fee options
  flatFee: v.optional(
    v.object({
      perVideo: v.optional(v.number()), // Fixed amount per video
      timePeriod: v.optional(
        v.object({
          amount: v.number(), // Amount per period
          days: v.number(), // Days per period
        }),
      ),
    }),
  ),

  // CPM rate options
  cpmRate: v.optional(
    v.union(
      v.object({
        type: v.literal("totalViews"), // Aggregate views across all videos
        threshold: v.number(), // Minimum views to qualify
        rate: v.number(), // CPM rate (per 1000 views)
        maxPayout: v.optional(v.number()), // Maximum payout cap
        cutoffPeriod: v.number(), // Days after contract end to calculate
      }),
      v.object({
        type: v.literal("perVideo"), // Per-video CPM calculation
        threshold: v.number(), // Minimum views per video
        rate: v.number(), // CPM rate (per 1000 views)
        maxPayout: v.optional(v.number()), // Maximum payout per video
        cutoffPeriod: v.number(), // Days after video post to calculate
      }),
    ),
  ),

  // Contract dates
  startDate: v.number(),
  endDate: v.number(),

  // Required videos
  requiredVideos: v.object({
    count: v.number(), // Videos per period
    duration: v.number(), // Days per period
  }),
});
```

## Flat Fee Calculation

### Time Period-Based Flat Fee

Calculates earnings based on elapsed time periods:

```typescript
// From convex/helpers.ts
const daysSinceContractHasStarted = Math.floor(
  (Date.now() - contract.startDate) / (1000 * 60 * 60 * 24),
);

const contractDurationInDays = Math.floor(
  (contract.endDate + 24 * 60 * 60 * 1000 - contract.startDate) /
    (1000 * 60 * 60 * 24),
);

const daysToCalculate =
  contract.status === "completed" || contract.status === "terminated"
    ? contractDurationInDays
    : daysSinceContractHasStarted;

const earningsFlatFee = contract.flatFee?.timePeriod
  ? daysToCalculate >= contract.flatFee.timePeriod.days
    ? Math.floor(daysToCalculate / contract.flatFee.timePeriod.days) *
      contract.flatFee.timePeriod.amount
    : 0
  : 0;
```

**Example**:

- Contract: $100 per 30 days
- Contract duration: 75 days
- Calculation: `Math.floor(75 / 30) * 100 = 2 * 100 = $200`

**Important**: The contract end date includes the last day (adds 24 hours to endDate).

### Per-Video Flat Fee

Fixed amount for each approved video:

```typescript
const approvedVideos = videos.filter(
  (video) => video.status === "approved" || !video.status,
);

const earningsPerVideoBonus =
  (contract.flatFee?.perVideo ?? 0) * approvedVideos.length;
```

**Example**:

- Per-video fee: $50
- Approved videos: 5
- Calculation: `5 * 50 = $250`

## CPM Calculation

CPM (Cost Per Mille) calculates earnings based on video views. There are two types:

### 1. Per-Video CPM

Each video's earnings are calculated individually:

```typescript
// From convex/helpers.ts
const earningsCPM =
  contract.cpmRate?.type === "perVideo"
    ? approvedVideos.reduce((acc, video) => {
        if (video.earnings) {
          return acc + video.earnings;
        }
        return acc;
      }, 0)
    : // ... totalViews calculation
```

**Individual Video Earnings** (calculated when video stats are updated):

```typescript
// From convex/helpers.ts
export const calculateVideoEarnings = (
  contract: Doc<"creatorContracts">,
  stats: VideoStats,
) => {
  const flatFee = contract.flatFee?.perVideo ?? 0;
  const cpm = contract.cpmRate?.type === "perVideo" ? contract.cpmRate.rate : 0;
  const maxPayout = contract.cpmRate?.maxPayout ?? 0;

  // Check if video meets minimum view threshold
  const hasAchievedMinimumViewsForVideo =
    stats.views >= (contract.cpmRate?.threshold ?? 0);

  if (!hasAchievedMinimumViewsForVideo) {
    return 0;
  }

  // Calculate: flat fee + (CPM * views / 1000)
  const earnings = maxPayout
    ? Math.min(flatFee + (cpm * stats.views) / 1000, maxPayout)
    : flatFee + (cpm * stats.views) / 1000;

  return isNaN(earnings) ? 0 : earnings;
};
```

**Example**:

- Per-video flat fee: $10
- CPM rate: $2 per 1000 views
- Video views: 25,000
- Threshold: 10,000 views
- Calculation: `10 + (2 * 25000 / 1000) = 10 + 50 = $60`

**With Max Payout**:

- Max payout: $100
- Calculation: `Math.min(60, 100) = $60` (no cap hit)
- If views were 100,000: `10 + (2 * 100000 / 1000) = 210`, capped at `$100`

### 2. Total Views CPM

Aggregates views across all videos and applies CPM to the total:

```typescript
const viewsSoFarAcrossAllVideos = approvedVideos.reduce((acc, video) => {
  if (video.views) {
    return acc + video.views;
  }
  return acc;
}, 0);

const earningsCPM =
  contract.cpmRate?.type === "totalViews"
    ? viewsSoFarAcrossAllVideos > contract.cpmRate.threshold
      ? (contract.cpmRate.rate * viewsSoFarAcrossAllVideos) / 1000
      : 0
    : 0;
```

**Example**:

- Total views threshold: 50,000
- Total views across all videos: 75,000
- CPM rate: $2 per 1000 views
- Calculation: `(2 * 75000) / 1000 = $150`

**Important**: The rate is divided by 1000 to match the CPM (Cost Per Mille) standard, consistent with per-video CPM calculations.

## Cutoff Periods

Cutoff periods allow views to accumulate after contract end or video posting before final earnings are calculated:

### Contract Cutoff Period

For `totalViews` CPM type, views accumulate until cutoff period ends:

```typescript
const cutoffPeriod = contract.cpmRate?.cutoffPeriod ?? 0;
const cutoffDate = new Date(
  contract.endDate + cutoffPeriod * 24 * 60 * 60 * 1000,
);

// Payment cannot be processed until cutoffDate
if (cutoffDate > new Date()) {
  throw new Error("Payment cannot be processed until cutoff period ends");
}
```

**Example**:

- Contract ends: Jan 1
- Cutoff period: 7 days
- Final views calculated: Jan 8
- Payment can be processed: After Jan 8

### Video Cutoff Period

For `perVideo` CPM type, each video has its own cutoff period:

```typescript
// Video earnings are calculated after cutoff period
const videoPostDate = video.postDate;
const videoCutoffDate = new Date(
  videoPostDate + contract.cpmRate.cutoffPeriod * 24 * 60 * 60 * 1000,
);

// Only calculate earnings if cutoff period has passed
if (Date.now() >= videoCutoffDate) {
  const earnings = calculateVideoEarnings(contract, videoStats);
  await updateVideoEarnings(videoId, earnings);
}
```

**Example**:

- Video posted: Jan 1
- Cutoff period: 14 days
- Final views calculated: Jan 15
- Earnings locked: After Jan 15

## Video Filtering

Only approved videos count toward earnings:

```typescript
const approvedVideos = videos.filter(
  (video) => video.status === "approved" || !video.status,
);
```

**Statuses that count**:

- `approved` - Explicitly approved
- `undefined`/`null` - No status (treated as approved for backward compatibility)

**Statuses that don't count**:

- `rejected` - Rejected videos
- `ai_rejected` - AI rejected
- `team_rejected` - Team rejected
- Any `*_reviewing` status - Still in review

## Contract Duration Calculation

The contract duration includes the last day:

```typescript
// From convex/helpers.ts
const contractDurationInDays = Math.floor(
  (contract.endDate + 24 * 60 * 60 * 1000 - contract.startDate) /
    (1000 * 60 * 60 * 24),
);
```

**Why add 24 hours?** To include the last day of the contract in the duration calculation.

**Example**:

- Start: Jan 1, 00:00
- End: Jan 31, 23:59
- Without adjustment: 30 days
- With adjustment: 31 days (includes Jan 31)

## Max Payout Caps

Both CPM types support maximum payout caps:

```typescript
// Per-video max payout
const earnings = maxPayout
  ? Math.min(flatFee + (cpm * stats.views) / 1000, maxPayout)
  : flatFee + (cpm * stats.views) / 1000;

// Total views max payout (if implemented)
// Note: Current implementation doesn't cap totalViews CPM
```

**Example**:

- Video earnings: $150
- Max payout: $100
- Final earnings: `Math.min(150, 100) = $100`

## Complete Calculation Example

**Contract Terms**:

- Flat fee: $100 per 30 days
- Per-video bonus: $25
- CPM: $2 per 1000 views (perVideo type)
- Threshold: 10,000 views per video
- Max payout: $200 per video
- Contract: 60 days
- Videos: 3 approved videos

**Calculation**:

1. **Flat Fee**:

   - Duration: 60 days
   - Periods: `Math.floor(60 / 30) = 2`
   - Earnings: `2 * 100 = $200`

2. **Per-Video Bonus**:

   - Videos: 3
   - Earnings: `3 * 25 = $75`

3. **CPM Earnings**:
   - Video 1: 15,000 views → `25 + (2 * 15000 / 1000) = 25 + 30 = $55`
   - Video 2: 50,000 views → `25 + (2 * 50000 / 1000) = 25 + 100 = $125`
   - Video 3: 100,000 views → `25 + (2 * 100000 / 1000) = 225`, capped at `$200`
   - Total CPM: `55 + 125 + 200 = $380`

**Total Earnings**: `200 + 75 + 380 = $655`

## Key Files

- `convex/helpers.ts` - `calculateEarningsForContract()` and `calculateVideoEarnings()`
- `convex/schema.ts` - Contract structure definitions
- `convex/videos.ts` - Video earnings updates and cutoff period handling

## Common Patterns

### Calculating Contract Earnings

```typescript
import { calculateEarningsForContract } from "./helpers";

const videos = await getVideosByContractId(contractId);
const validVideos = videos.filter((v) => v.status === "approved" || !v.status);

const earnings = calculateEarningsForContract(contract, validVideos);
const total =
  earnings.earningsFlatFee +
  earnings.earningsPerVideoBonus +
  earnings.earningsCPM;
```

### Checking Video Eligibility

```typescript
const hasMinimumViews = video.views >= (contract.cpmRate?.threshold ?? 0);
const isApproved = video.status === "approved" || !video.status;
const qualifies = hasMinimumViews && isApproved;
```

### Handling Cutoff Periods

```typescript
const cutoffDate = new Date(
  contract.endDate + contract.cpmRate.cutoffPeriod * 24 * 60 * 60 * 1000,
);
const canCalculateFinalEarnings = Date.now() >= cutoffDate;
```

## Edge Cases

1. **No Videos**: If no videos are approved, only flat fee (if time-based) counts
2. **Views Below Threshold**: Videos below threshold earn $0 for CPM (but may still get per-video bonus)
3. **Contract Not Ended**: For active contracts, only elapsed time periods count toward flat fee
4. **Max Payout**: If earnings exceed max payout, they're capped (per-video only)
5. **Zero Views**: Videos with 0 views still get per-video bonus if contract has `flatFee.perVideo`
6. **Missing Video Stats**: Videos without view counts are excluded from CPM calculations
7. **Currency**: All calculations use the contract's currency (USD, EUR, GBP)

## Important Notes

1. **Total Views CPM Rate**: The `totalViews` CPM rate is divided by 1000 to match the CPM (Cost Per Mille) standard, consistent with per-video CPM calculations.

2. **Cutoff Period Timing**: Cutoff periods are enforced at payment time, not calculation time. Views continue to accumulate until payment is processed.

3. **Video Status**: Videos without a status (`undefined`/`null`) are treated as approved for backward compatibility.

4. **Contract End Date**: The last day is included in duration calculations by adding 24 hours to `endDate`.
