# Cron Jobs & Automated Tasks

## Overview

The system uses Convex cron jobs to automate video tracking, stats updates, token refresh, and contract completion. All cron jobs use a batch processing pattern with cursor-based pagination to handle large datasets efficiently.

## Cron Job Schedules

Four main cron jobs run on different schedules:

```typescript
// From convex/crons.ts
const crons = cronJobs();

// 1. Update video stats - Every hour
crons.cron(
  "update video stats",
  "0 * * * *", // Every hour at :00
  internal.crons.updateAllVideoStats,
  { cursor: null, numItems: 100 },
);

// 2. Auto-track videos - Twice daily
crons.cron(
  "auto-track videos",
  "0 8,20 * * *", // 8am and 8pm every day
  internal.crons.autoTrackVideos,
  { cursor: null, numItems: 100 },
);

// 3. Refresh creator auth tokens - Every 2 days
crons.cron(
  "refresh creator auth tokens",
  "0 0 */2 * *", // Midnight every 2 days
  internal.crons.refreshCreatorAuthTokens,
  { cursor: null, numItems: 100 },
);

// 4. Update creator contracts - Daily
crons.cron(
  "update creator contracts",
  "0 0 * * *", // Midnight every day
  internal.crons.updateCreatorContracts,
  { cursor: null, numItems: 100 },
);
```

## Batch Processing Pattern

All cron jobs use the same batch processing pattern to handle large datasets:

```typescript
export const updateAllVideoStats = internalMutation({
  args: {
    cursor: v.union(v.string(), v.null()),
    numItems: v.number(),
  },
  handler: async (ctx, args) => {
    // Skip in development
    if (process.env.NODE_ENVIRONMENT !== "production") {
      return;
    }

    // 1. Retrieve batch using pagination
    const { page, continueCursor, isDone } = await ctx.db
      .query("contractVideos")
      .order("desc")
      .paginate(args);

    if (page.length === 0) {
      return { processed: 0 };
    }

    // 2. Schedule actions for each item with delays
    let processedCount = 0;
    for (const video of page) {
      await ctx.scheduler.runAfter(
        300 * processedCount, // 300ms delay between each
        internal.videos.updateVideoStats,
        { contractVideoId: video._id },
      );
      processedCount++;
    }

    // 3. Recursively schedule next batch if not done
    if (!isDone) {
      await ctx.scheduler.runAfter(0, internal.crons.updateAllVideoStats, {
        cursor: continueCursor,
        numItems: args.numItems,
      });
    }

    return { processed: processedCount };
  },
});
```

**Key Features**:

- **Cursor-based pagination**: Processes 100 items per batch
- **Rate limiting**: 300ms delay between scheduled actions
- **Recursive scheduling**: Automatically schedules next batch
- **Production-only**: Skips execution in development

## 1. Update Video Stats

**Schedule**: Every hour (`0 * * * *`)

**Purpose**: Updates view counts, likes, comments, and other metrics for all contract videos.

```typescript
// From convex/crons.ts
export const updateAllVideoStats = internalMutation({
  handler: async (ctx, args) => {
    const { page, continueCursor, isDone } = await ctx.db
      .query("contractVideos")
      .order("desc")
      .paginate(args);

    for (const video of page) {
      await ctx.scheduler.runAfter(
        300 * processedCount,
        internal.videos.updateVideoStats,
        { contractVideoId: video._id },
      );
      processedCount++;
    }

    // Schedule next batch
    if (!isDone) {
      await ctx.scheduler.runAfter(0, internal.crons.updateAllVideoStats, {
        cursor: continueCursor,
        numItems: args.numItems,
      });
    }
  },
});
```

**What it does**:

1. Fetches videos in batches of 100
2. Schedules `updateVideoStats` action for each video
3. Each action fetches latest stats from platform APIs
4. Updates video earnings if CPM-based contract
5. Creates analytics snapshot in `contractVideoAnalytics` table

**Rate Limiting**: 300ms between each video update to avoid API rate limits.

## 2. Auto-Track Videos

**Schedule**: 8am and 8pm daily (`0 8,20 * * *`)

**Purpose**: Automatically discovers and adds new videos posted by creators for contracts with auto-tracking enabled.

```typescript
// From convex/crons.ts
export const autoTrackVideos = internalMutation({
  handler: async (ctx, args) => {
    const { page, continueCursor, isDone } = await ctx.db
      .query("users")
      .order("desc")
      .paginate(args);

    for (const user of page) {
      await ctx.scheduler.runAfter(
        300 * processedCount,
        internal.socials.autoTrackSocials,
        { userId: user._id },
      );
      processedCount++;
    }

    // Schedule next batch
    if (!isDone) {
      await ctx.scheduler.runAfter(0, internal.crons.autoTrackVideos, {
        cursor: continueCursor,
        numItems: args.numItems,
      });
    }
  },
});
```

**What it does**:

1. Processes all users in batches
2. For each user, calls `autoTrackSocials` action
3. Action checks `trackAutomatically` field for each platform account
4. Fetches videos posted since contract start date
5. Adds new videos to contracts automatically
6. Stops tracking if contract is no longer active

**Auto-Tracking Logic**:

```typescript
// From convex/socials.ts
for (const account of platformAuthTokens) {
  if (account.trackAutomatically) {
    for (const contractId of account.trackAutomatically) {
      const contract = await getPartnershipInternal({ contractId });

      if (contract.status !== "active") {
        // Stop tracking inactive contracts
        await stopTrackingVideosInternal({ contractId, platform, handle });
        continue;
      }

      // Fetch videos posted since contract start
      const videos = await getAllPlatformPosts({
        accessToken: account.accessToken,
        startDate: contract.startDate,
      });

      // Add videos to contract
      for (const video of videos) {
        await addPartnershipVideoInternal({
          contractId: contractId,
          url: video.url,
        });
      }
    }
  }
}
```

## 3. Refresh Creator Auth Tokens

**Schedule**: Every 2 days at midnight (`0 0 */2 * *`)

**Purpose**: Refreshes OAuth tokens for Instagram, TikTok, and YouTube to prevent expiration.

```typescript
// From convex/crons.ts
export const refreshCreatorAuthTokens = internalMutation({
  handler: async (ctx, args) => {
    const { page, continueCursor, isDone } = await ctx.db
      .query("users")
      .order("desc")
      .paginate(args);

    for (const user of page) {
      // Schedule all three platform refreshes with delays
      await ctx.scheduler.runAfter(
        300 * processedCount,
        internal.socials.refreshInstagramAccessToken,
        { userId: user._id },
      );

      await ctx.scheduler.runAfter(
        300 * processedCount,
        internal.socials.refreshTiktokAccessToken,
        { userId: user._id },
      );

      await ctx.scheduler.runAfter(
        300 * processedCount,
        internal.socials.refreshYouTubeAccessToken,
        { userId: user._id },
      );

      processedCount++;
    }

    // Schedule next batch
    if (!isDone) {
      await ctx.scheduler.runAfter(0, internal.crons.refreshCreatorAuthTokens, {
        cursor: continueCursor,
        numItems: args.numItems,
      });
    }
  },
});
```

**What it does**:

1. Processes all users in batches
2. For each user, refreshes tokens for all connected platforms
3. Updates `creatorAuthTokens` table with new tokens
4. Handles errors gracefully (continues to next account if one fails)

**Token Expiry Times**:

- **Instagram**: 60 days (refreshed every ~50 days)
- **TikTok**: Varies (refreshed proactively)
- **YouTube**: 1 hour (but refreshable, refreshed proactively)

## 4. Update Creator Contracts

**Schedule**: Daily at midnight (`0 0 * * *`)

**Purpose**: Marks completed contracts, sends completion emails, and schedules invoice reminders.

```typescript
// From convex/crons.ts
export const updateCreatorContracts = internalMutation({
  handler: async (ctx, args) => {
    const { page, continueCursor, isDone } = await ctx.db
      .query("creatorContracts")
      .order("desc")
      .paginate(args);

    for (const contract of page) {
      if (contract.status === "active" && contract.endDate) {
        const endDate = new Date(contract.endDate);
        const nextDay = new Date(endDate);
        nextDay.setDate(nextDay.getDate() + 1);
        nextDay.setHours(0, 0, 0, 0); // Start of next day

        // Check if contract ended yesterday or earlier
        if (new Date() >= nextDay) {
          // Mark as completed
          await ctx.db.patch(contract._id, {
            status: "completed",
          });

          // Send completion emails
          await sendContractCompletionEmails(contract);

          // Schedule invoice reminder if cutoff period exists
          if (cutoffPeriod && cutoffPeriod > 0) {
            await scheduleInvoiceReminder(contract, cutoffPeriod);
          }

          // Update campaign status if all contracts ended
          await updateCampaignStatus(contract.campaignId);
        }
      }
    }

    // Schedule next batch
    if (!isDone) {
      await ctx.scheduler.runAfter(0, internal.crons.updateCreatorContracts, {
        cursor: continueCursor,
        numItems: args.numItems,
      });
    }
  },
});
```

### Contract Completion Logic

```typescript
// From convex/crons.ts
// 1. Mark contract as completed
await ctx.db.patch(contract._id, { status: "completed" });

// 2. Send completion emails
const creatorUser = await ctx.db.get(creator.userId);
if (creatorUser?.email) {
  await ctx.scheduler.runAfter(
    0,
    internal.email.templates.creatorEmail.sendContractCompletionEmail,
    {
      email: creatorUser.email,
      appName: app.name,
      cutoffPeriod,
    },
  );
}

// 3. Send founder notification
const founderEmails = await getFounderEmails(contract.appId);
await ctx.scheduler.runAfter(
  0,
  internal.email.templates.founderEmail.sendFounderContractCompletionEmail,
  {
    appName: app.name,
    creatorName: creatorUser.name,
    cutoffPeriod,
    founderEmails,
  },
);
```

### Invoice Reminder Scheduling

```typescript
// From convex/crons.ts
if (cutoffPeriod && cutoffPeriod > 0) {
  // Calculate reminder date: contract.endDate + cutoffPeriod days
  const invoiceReminderDate = new Date(
    contract.endDate + cutoffPeriod * 24 * 60 * 60 * 1000,
  );
  const currentTime = new Date();
  const delayMs = invoiceReminderDate.getTime() - currentTime.getTime();

  // Only schedule if reminder date is in the future
  if (delayMs > 0) {
    // Cap delay at 30 days to prevent extremely long delays
    const maxDelayMs = 30 * 24 * 60 * 60 * 1000; // 30 days
    const finalDelayMs = Math.min(delayMs, maxDelayMs);

    await ctx.scheduler.runAfter(
      finalDelayMs,
      internal.crons.sendScheduledInvoiceReminder,
      {
        creatorEmail: creatorUser.email,
        appName: app.name,
      },
    );
  } else {
    // If reminder date has passed, send immediately
    await ctx.scheduler.runAfter(
      0,
      internal.crons.sendScheduledInvoiceReminder,
      {
        creatorEmail: creatorUser.email,
        appName: app.name,
      },
    );
  }
}
```

**Invoice Reminder Logic**:

- Reminder sent `cutoffPeriod` days after contract ends
- Allows views to accumulate before final earnings calculation
- Capped at 30 days to prevent extremely long delays
- If cutoff period has already passed, sends immediately

### Campaign Status Update

```typescript
// From convex/crons.ts
const campaign = await ctx.db.get(contract.campaignId);
if (campaign?.endDate) {
  const campaignEndDate = new Date(campaign.endDate);
  const nextCampaignDay = new Date(campaignEndDate);
  nextCampaignDay.setDate(nextCampaignDay.getDate() + 1);
  nextCampaignDay.setHours(0, 0, 0, 0);

  // Mark campaign as ended if end date passed
  if (campaign?.status !== "ended" && new Date() >= nextCampaignDay) {
    await ctx.db.patch(campaign._id, { status: "ended" });
  }
}
```

## Scheduled Invoice Reminder

**Triggered**: By `updateCreatorContracts` cron based on cutoff period

**Purpose**: Sends reminder email to creator to upload invoice after cutoff period ends.

```typescript
// From convex/crons.ts
export const sendScheduledInvoiceReminder = internalMutation({
  args: {
    creatorEmail: v.string(),
    appName: v.string(),
  },
  handler: async (ctx, args) => {
    await ctx.scheduler.runAfter(
      0,
      internal.email.templates.creatorEmail.sendInvoiceReminderEmail,
      {
        email: args.creatorEmail,
        appName: args.appName,
      },
    );
  },
});
```

## Rate Limiting Strategy

All cron jobs use a 300ms delay between scheduled actions:

```typescript
await ctx.scheduler.runAfter(
  300 * processedCount, // 300ms * index
  internal.action,
  { ...args },
);
```

**Why 300ms?**

- Prevents overwhelming external APIs (social media platforms)
- Spreads load over time
- Reduces risk of rate limit errors
- Allows for graceful error handling

**Example**: Processing 100 videos takes ~30 seconds total (100 \* 300ms).

## Error Handling

Cron jobs handle errors gracefully:

```typescript
// From convex/socials.ts - refreshInstagramAccessToken
for (const instagramAccount of creatorAuthTokens.instagram || []) {
  try {
    const response = await fetch(...);
    if (!response.ok) {
      console.error(`Instagram API Error for ${account.handle}:`, errorText);
      continue; // Skip to next account
    }
    // Update token
  } catch (error) {
    console.error(`Error for ${account.handle}:`, error);
    continue; // Continue processing other accounts
  }
}
```

**Error Handling Patterns**:

- Log errors but don't throw
- Continue processing remaining items
- Individual failures don't stop batch processing
- Errors are logged for debugging

## Development vs Production

All cron jobs skip execution in development:

```typescript
if (process.env.NODE_ENVIRONMENT !== "production") {
  console.log("Skipping in development");
  return;
}
```

**Why?**

- Prevents unnecessary API calls during development
- Avoids rate limiting issues
- Reduces costs (external API usage)
- Faster development iteration

## Key Files

- `convex/crons.ts` - All cron job definitions and batch processors
- `convex/videos.ts` - Video stats update logic
- `convex/socials.ts` - Auto-tracking and token refresh logic
- `convex/email/templates/` - Email templates for notifications

## Common Patterns

### Batch Processing Template

```typescript
export const processBatch = internalMutation({
  args: {
    cursor: v.union(v.string(), v.null()),
    numItems: v.number(),
  },
  handler: async (ctx, args) => {
    // 1. Get batch
    const { page, continueCursor, isDone } = await ctx.db
      .query("tableName")
      .paginate(args);

    // 2. Process items
    let processedCount = 0;
    for (const item of page) {
      await ctx.scheduler.runAfter(300 * processedCount, internal.action, {
        itemId: item._id,
      });
      processedCount++;
    }

    // 3. Schedule next batch
    if (!isDone) {
      await ctx.scheduler.runAfter(0, internal.crons.processBatch, {
        cursor: continueCursor,
        numItems: args.numItems,
      });
    }

    return { processed: processedCount };
  },
});
```

### Scheduling with Delays

```typescript
// Spread actions over time
for (let i = 0; i < items.length; i++) {
  await ctx.scheduler.runAfter(
    i * 300, // 300ms delay between each
    internal.action,
    { itemId: items[i]._id },
  );
}
```

## Edge Cases

1. **Empty Batches**: If no items found, cron job returns early
2. **Last Batch**: `isDone` flag prevents infinite recursion
3. **Token Refresh Failures**: Individual account failures don't stop batch
4. **Contract Already Completed**: Duplicate completion checks prevent duplicate emails
5. **Cutoff Period Past**: Invoice reminders sent immediately if cutoff already passed
6. **Campaign Already Ended**: Campaign status update checks current status
7. **Development Mode**: All crons skip execution in non-production environments

## Important Notes

1. **Cursor Pagination**: Uses Convex's built-in pagination with cursors
2. **Recursive Scheduling**: Each batch schedules the next batch automatically
3. **Rate Limiting**: 300ms delays prevent API rate limit issues
4. **Production Only**: All crons skip in development to avoid unnecessary API calls
5. **Error Resilience**: Individual failures don't stop batch processing
6. **Scheduled Actions**: Uses `ctx.scheduler.runAfter()` to spread load over time
7. **Batch Size**: All crons process 100 items per batch (configurable via `numItems`)
