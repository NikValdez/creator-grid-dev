// add cronjob that runs every hour to update video stats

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
      // wait 1 second between each video
      await new Promise((resolve) => setTimeout(resolve, 1000));

      await ctx.scheduler.runAfter(0, internal.videos.updateVideoStats, {
        contractVideoId: video._id,
      });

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
      // wait 5 seconds between each user
      await new Promise((resolve) => setTimeout(resolve, 5000));

      await ctx.scheduler.runAfter(0, internal.socials.autoTrackSocials, {
        userId: user._id,
      });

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

const crons = cronJobs();

crons.cron(
  "update video stats",
  "0 * * * *", // Run every hour (e.g., 8:00, 9:00, 10:00, etc.)
  internal.crons.updateAllVideoStats,
  { cursor: null, numItems: 100 },
);

// need to add all the cronjobs that refresh the tokens
crons.cron(
  "auto-track videos",
  "0 8,20 * * *", // Run at 8am and 8pm every day
  internal.crons.autoTrackVideos,
  { cursor: null, numItems: 100 },
);

export default crons;
