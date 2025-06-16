// add cronjob that runs every hour to update video stats

import { Id } from "./_generated/dataModel";
import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";
import { internalMutation } from "./_generated/server";
import { v } from "convex/values";

export const updateAllVideoStats = internalMutation({
  args: {
    cursor: v.union(v.string(), v.null()),
    numItems: v.number(),
  },
  handler: async (ctx, args) => {
    if (process.env.NODE_ENVIRONMENT !== "production") {
      console.log("Skipping video stats update in development");
      return;
    }

    // Retrieve videos in batches for efficient processing
    const { page, continueCursor, isDone } = await ctx.db
      .query("contractVideos")
      .order("desc")
      .paginate(args);

    if (page.length === 0) {
      console.log("No more videos to process");
      return { processed: 0 };
    }

    let processedCount = 0;

    for (const video of page) {
      await ctx.scheduler.runAfter(
        300 * processedCount,
        internal.videos.updateVideoStats,
        {
          contractVideoId: video._id,
        },
      );

      processedCount++;
    }

    //Schedule next batch recursively if not done
    if (!isDone) {
      await ctx.scheduler.runAfter(0, internal.crons.updateAllVideoStats, {
        cursor: continueCursor,
        numItems: args.numItems,
      });
    }

    console.log(`Processed ${processedCount} videos`);

    return { processed: processedCount };
  },
});

export const autoTrackVideos = internalMutation({
  args: {
    cursor: v.union(v.string(), v.null()),
    numItems: v.number(),
  },
  handler: async (ctx, args) => {
    if (process.env.NODE_ENVIRONMENT !== "production") {
      console.log("Skipping video stats update in development");
      return;
    }

    // Retrieve users in batches for efficient processing
    const { page, continueCursor, isDone } = await ctx.db
      .query("users")
      .order("desc")
      .paginate(args);

    if (page.length === 0) {
      console.log("No more users to process");
      return { processed: 0 };
    }

    let processedCount = 0;

    for (const user of page) {
      await ctx.scheduler.runAfter(
        300 * processedCount,
        internal.socials.autoTrackSocials,
        {
          userId: user._id,
        },
      );

      processedCount++;
    }

    //Schedule next batch recursively if not done
    if (!isDone) {
      await ctx.scheduler.runAfter(0, internal.crons.autoTrackVideos, {
        cursor: continueCursor,
        numItems: args.numItems,
      });
    }

    console.log(`Processed ${processedCount} users`);

    return { processed: processedCount };
  },
});

export const updateCreatorContracts = internalMutation({
  args: {
    cursor: v.union(v.string(), v.null()),
    numItems: v.number(),
  },
  handler: async (ctx, args) => {
    const { page, continueCursor, isDone } = await ctx.db
      .query("creatorContracts")
      .order("desc")
      .paginate(args);

    if (page.length === 0) {
      console.log("No more creator contracts to process");
      return { processed: 0 };
    }

    let processedCount = 0;
    for (const contract of page) {
      if (contract.status === "active" && contract.endDate) {
        const endDate = new Date(contract.endDate);
        const oneDayAfterEnd = new Date(
          endDate.getTime() + 24 * 60 * 60 * 1000,
        );

        if (new Date() > oneDayAfterEnd) {
          await ctx.db.patch(contract._id, {
            status: "completed",
          });

          const campaign = await ctx.db.get(
            contract.campaignId as Id<"campaigns">,
          );

          if (campaign?.endDate) {
            const campaignEndDate = new Date(campaign.endDate);
            const oneDayAfterCampaignEnd = new Date(
              campaignEndDate.getTime() + 24 * 60 * 60 * 1000,
            );

            if (
              campaign?.status !== "ended" &&
              new Date() > oneDayAfterCampaignEnd
            ) {
              await ctx.db.patch(campaign._id, {
                status: "ended",
              });
            }
          }

          processedCount++;
        }
      }
    }

    //Schedule next batch recursively if not done
    if (!isDone) {
      await ctx.scheduler.runAfter(0, internal.crons.updateCreatorContracts, {
        cursor: continueCursor,
        numItems: args.numItems,
      });
    }

    console.log(`Processed ${processedCount} contracts`);

    return { processed: processedCount };
  },
});

export const refreshCreatorAuthTokens = internalMutation({
  args: {
    cursor: v.union(v.string(), v.null()),
    numItems: v.number(),
  },
  handler: async (ctx, args) => {
    if (process.env.NODE_ENVIRONMENT !== "production") {
      console.log("Skipping creator auth token refresh in development");
      return;
    }

    const { page, continueCursor, isDone } = await ctx.db
      .query("users")
      .order("desc")
      .paginate(args);

    if (page.length === 0) {
      console.log("No more tokens to process");
      return { processed: 0 };
    }

    let processedCount = 0;

    for (const user of page) {
      await ctx.scheduler.runAfter(
        300 * processedCount,
        internal.socials.refreshInstagramAccessToken,
        {
          userId: user._id,
        },
      );

      await ctx.scheduler.runAfter(
        300 * processedCount,
        internal.socials.refreshTiktokAccessToken,
        {
          userId: user._id,
        },
      );

      await ctx.scheduler.runAfter(
        300 * processedCount,
        internal.socials.refreshYouTubeAccessToken,
        {
          userId: user._id,
        },
      );
      processedCount++;
    }

    if (!isDone) {
      await ctx.scheduler.runAfter(0, internal.crons.refreshCreatorAuthTokens, {
        cursor: continueCursor,
        numItems: args.numItems,
      });
    }

    console.log(`Processed ${processedCount} users`);

    return { processed: processedCount };
  },
});

const crons = cronJobs();

crons.cron(
  "update video stats",
  "0 * * * *", // Run every hour (e.g., 8:00, 9:00, 10:00, etc.)
  internal.crons.updateAllVideoStats,
  { cursor: null, numItems: 100 },
);

crons.cron(
  "auto-track videos",
  "0 8,20 * * *", // Run at 8am and 8pm every day
  internal.crons.autoTrackVideos,
  { cursor: null, numItems: 100 },
);

crons.cron(
  "refresh creator auth tokens",
  "0 0 */2 * *", // Run at midnight every 2 days
  internal.crons.refreshCreatorAuthTokens,
  { cursor: null, numItems: 100 },
);

crons.cron(
  "update creator contracts",
  "0 0 * * *", // Run at midnight every day
  internal.crons.updateCreatorContracts,
  { cursor: null, numItems: 100 },
);

export default crons;
