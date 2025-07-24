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
        const nextDay = new Date(endDate);
        nextDay.setDate(nextDay.getDate() + 1);
        nextDay.setHours(0, 0, 0, 0); // Start of next day

        if (new Date() >= nextDay) {
          // Only send emails if we're actually changing the status from active to completed
          // This prevents sending duplicate emails if the cron runs multiple times
          console.log(`Contract ${contract._id} is being marked as completed`);

          await ctx.db.patch(contract._id, {
            status: "completed",
          });

          // Send email notifications for contract completion
          const creator = await ctx.db.get(contract.creatorId);
          const app = await ctx.db.get(contract.appId);

          if (creator && app?.name) {
            // Get the user information from the creator
            const creatorUser = await ctx.db.get(creator.userId);

            if (creatorUser?.email) {
              // Extract cutoff period from contract
              let cutoffPeriod: number | undefined;
              if (contract.cpmRate?.cutoffPeriod) {
                cutoffPeriod = contract.cpmRate.cutoffPeriod;
              }

              console.log(
                `Processing contract completion for ${creatorUser.email} - Contract ID: ${contract._id}, Cutoff Period: ${cutoffPeriod || "None"}`,
              );

              // Send email to creator
              await ctx.scheduler.runAfter(
                0,
                internal.email.templates.creatorEmail
                  .sendContractCompletionEmail,
                {
                  email: creatorUser.email,
                  appName: app.name,
                  cutoffPeriod,
                },
              );

              // Schedule invoice reminder email after cutoff period (if exists)
              if (cutoffPeriod && cutoffPeriod > 0) {
                // Calculate the exact date when invoice reminder should be sent
                // This is: contract.endDate + cutoffPeriod days
                const invoiceReminderDate = new Date(
                  contract.endDate + cutoffPeriod * 24 * 60 * 60 * 1000,
                );
                const currentTime = new Date();

                // Calculate delay from now to the target reminder date
                const delayMs =
                  invoiceReminderDate.getTime() - currentTime.getTime();

                // Only schedule if the reminder date is in the future
                if (delayMs > 0) {
                  // Cap the delay at 30 days to prevent extremely long delays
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

                  console.log(
                    `Scheduled invoice reminder for ${creatorUser.email} to be sent on ${invoiceReminderDate.toISOString()} (delay: ${Math.round(finalDelayMs / (24 * 60 * 60 * 1000))} days)`,
                  );
                } else {
                  if (
                    contract.paymentDate ||
                    contract.paidAmount ||
                    contract.creatorInvoice
                  ) {
                    console.log(
                      `Contract ${contract._id} already has payment info - skipping invoice reminder`,
                    );
                    continue;
                  }
                  // If the reminder date has already passed, send immediately
                  await ctx.scheduler.runAfter(
                    0,
                    internal.crons.sendScheduledInvoiceReminder,
                    {
                      creatorEmail: creatorUser.email,
                      appName: app.name,
                    },
                  );

                  console.log(
                    `Invoice reminder date has passed, sending immediately for ${creatorUser.email}`,
                  );
                }
              }

              // Get founder emails and send notification to founders
              const appFounders = await ctx.db
                .query("appFounders")
                .withIndex("by_app", (q) => q.eq("appId", contract.appId))
                .collect();

              const founderEmails: string[] = [];
              for (const appFounder of appFounders) {
                const founder = await ctx.db.get(appFounder.userId);
                if (founder?.email) {
                  founderEmails.push(founder.email);
                }
              }

              if (founderEmails.length > 0) {
                await ctx.scheduler.runAfter(
                  0,
                  internal.email.templates.founderEmail
                    .sendFounderContractCompletionEmail,
                  {
                    appName: app.name,
                    creatorName: creatorUser.name || creatorUser.email,
                    cutoffPeriod,
                    founderEmails,
                  },
                );
              }
            }
          }

          const campaign = await ctx.db.get(
            contract.campaignId as Id<"campaigns">,
          );

          if (campaign?.endDate) {
            const campaignEndDate = new Date(campaign.endDate);
            const nextCampaignDay = new Date(campaignEndDate);
            nextCampaignDay.setDate(nextCampaignDay.getDate() + 1);
            nextCampaignDay.setHours(0, 0, 0, 0); // Start of next day

            if (campaign?.status !== "ended" && new Date() >= nextCampaignDay) {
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
