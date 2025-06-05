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
    if (process.env.NODE_ENV !== "production") {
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

const crons = cronJobs();

crons.cron(
  "update video stats",
  "0 * * * *", // Run every hour (e.g., 8:00, 9:00, 10:00, etc.)
  internal.crons.updateAllVideoStats,
  { cursor: null, numItems: 100 },
);

// need to add all the cronjobs that refresh the tokens

export default crons;
