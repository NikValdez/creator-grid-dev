import { ConvexError, v } from "convex/values";

import { Doc } from "./_generated/dataModel";
import { getAuthUserId } from "@convex-dev/auth/server";
import { internalMutation } from "./_generated/server";
import { query } from "./_generated/server";

export const updateContractVideoAnalytics = internalMutation({
  args: {
    contractVideoId: v.id("contractVideos"),
  },
  handler: async (ctx, args) => {
    const video = await ctx.db.get(args.contractVideoId);
    if (!video) {
      console.log(`Video ${args.contractVideoId} not found`);
      return;
    }

    // Create a snapshot of the current video data
    const currentDate = Date.now();
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayTimestamp = todayStart.getTime();

    // Check if we already have an analytics entry for today
    const existingAnalytics = await ctx.db
      .query("contractVideoAnalytics")
      .withIndex("by_contract_video", (q) =>
        q.eq("contractVideoId", args.contractVideoId),
      )
      .filter((q) => q.gte(q.field("date"), todayTimestamp))
      .first();

    const analyticsData = {
      contractVideoId: args.contractVideoId,
      date: currentDate,
      views: video.views,
      likes: video.likes,
      comments: video.comments,
      shares: video.shares,
      state: video.status,
    };

    if (existingAnalytics) {
      // Update existing entry for today
      await ctx.db.patch(existingAnalytics._id, {
        date: currentDate, // Update timestamp to latest
        views: video.views,
        likes: video.likes,
        comments: video.comments,
        shares: video.shares,
        state: video.status,
      });
      console.log(`Updated analytics for video ${args.contractVideoId}`);
    } else {
      // Create new analytics entry
      await ctx.db.insert("contractVideoAnalytics", analyticsData);
      console.log(
        `Created new analytics entry for video ${args.contractVideoId}`,
      );
    }
  },
});

export const getCampaignVideoAnalytics = query({
  args: {
    campaignId: v.id("campaigns"),
    dateRange: v.optional(
      v.object({
        startDate: v.number(),
        endDate: v.number(),
      }),
    ),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    // Verify user has access to this campaign
    const campaign = await ctx.db.get(args.campaignId);
    if (!campaign) {
      throw new ConvexError("Campaign not found");
    }

    // Check if user is an app founder
    const isAppFounder = await ctx.db
      .query("appFounders")
      .withIndex("by_user_and_app", (q) =>
        q.eq("userId", userId).eq("appId", campaign.appId),
      )
      .first();

    if (!isAppFounder) {
      throw new ConvexError("Unauthorized - must be app founder");
    }

    // Get all contracts for this campaign
    const contracts = await ctx.db
      .query("creatorContracts")
      .withIndex("by_campaign", (q) => q.eq("campaignId", args.campaignId))
      .collect();

    // Get all videos for these contracts
    const allVideos = [];
    for (const contract of contracts) {
      const videos = await ctx.db
        .query("contractVideos")
        .withIndex("by_contract", (q) => q.eq("contractId", contract._id))
        .collect();
      allVideos.push(...videos);
    }

    // Filter videos that aren't rejected
    const validVideos = allVideos.filter(
      (video) => video.status !== "rejected",
    );

    // Get analytics data for all videos
    const videoAnalytics = new Map();
    for (const video of validVideos) {
      let analytics = await ctx.db
        .query("contractVideoAnalytics")
        .withIndex("by_contract_video", (q) =>
          q.eq("contractVideoId", video._id),
        )
        .collect();

      // Filter by date range if provided
      if (args.dateRange) {
        const { startDate, endDate } = args.dateRange;
        analytics = analytics.filter(
          (entry) => entry.date >= startDate && entry.date <= endDate,
        );
      }

      // Sort by date
      analytics.sort((a, b) => a.date - b.date);

      videoAnalytics.set(video._id, {
        video,
        analytics,
      });
    }

    // Group by platform and calculate aggregated metrics
    const platformData = new Map();
    const allDates = new Set();

    // Collect all unique dates across all videos
    for (const { analytics } of Array.from(videoAnalytics.values())) {
      for (const entry of analytics) {
        const dateKey = new Date(entry.date).toISOString().split("T")[0]; // YYYY-MM-DD
        allDates.add(dateKey);
      }
    }

    const sortedDates = Array.from(allDates).sort();

    // Initialize platform data structure
    for (const { video } of Array.from(videoAnalytics.values())) {
      const platform = video.platform || "unknown";
      if (!platformData.has(platform)) {
        platformData.set(platform, {
          platform,
          totalVideos: 0,
          currentViews: 0,
          currentLikes: 0,
          currentComments: 0,
          currentShares: 0,
          videos: [],
          historicalData: [], // Array of {date, views, likes, comments, shares}
        });
      }
    }

    // Calculate historical aggregated data for each platform
    for (const date of sortedDates) {
      for (const [platform, platformStats] of Array.from(
        platformData.entries(),
      )) {
        let dailyViews = 0;
        let dailyLikes = 0;
        let dailyComments = 0;
        let dailyShares = 0;
        let videosWithData = 0;

        // Sum up metrics for all videos on this platform for this date
        for (const { video, analytics } of Array.from(
          videoAnalytics.values(),
        )) {
          if (video.platform === platform) {
            // Find the analytics entry for this date (or closest previous date)
            const relevantEntry = analytics
              .filter((entry: Doc<"contractVideoAnalytics">) => {
                const entryDate = new Date(entry.date)
                  .toISOString()
                  .split("T")[0];
                return entryDate <= (date as string);
              })
              .sort(
                (
                  a: Doc<"contractVideoAnalytics">,
                  b: Doc<"contractVideoAnalytics">,
                ) => b.date - a.date,
              )[0]; // Get most recent entry up to this date

            if (relevantEntry) {
              dailyViews += relevantEntry.views || 0;
              dailyLikes += relevantEntry.likes || 0;
              dailyComments += relevantEntry.comments || 0;
              dailyShares += relevantEntry.shares || 0;
              videosWithData++;
            }
          }
        }

        platformStats.historicalData.push({
          date,
          views: dailyViews,
          likes: dailyLikes,
          comments: dailyComments,
          shares: dailyShares,
          videosWithData,
        });
      }
    }

    // Calculate current totals and video details for each platform
    for (const { video, analytics } of Array.from(videoAnalytics.values())) {
      const platform = video.platform || "unknown";
      const platformStats = platformData.get(platform);

      if (platformStats) {
        platformStats.totalVideos++;
        platformStats.currentViews += video.views || 0;
        platformStats.currentLikes += video.likes || 0;
        platformStats.currentComments += video.comments || 0;
        platformStats.currentShares += video.shares || 0;

        // Get creator info
        const contract = contracts.find((c) => c._id === video.contractId);
        let creatorName = "Unknown Creator";
        if (contract) {
          const creator = await ctx.db.get(contract.creatorId);
          if (creator) {
            const user = await ctx.db.get(creator.userId);
            creatorName = user?.name || "Unknown Creator";
          }
        }

        platformStats.videos.push({
          _id: video._id,
          title: video.title,
          url: video.url,
          views: video.views,
          likes: video.likes,
          comments: video.comments,
          shares: video.shares,
          postDate: video.postDate,
          creatorName,
          hasAnalyticsData: analytics.length > 0,
        });
      }
    }

    // Calculate growth metrics (24h change) for each platform
    const platformResults = Array.from(platformData.values()).map(
      (platformStats) => {
        const historical = platformStats.historicalData;
        let growth24h = 0;

        if (historical.length >= 2) {
          const latest = historical[historical.length - 1];
          const previous = historical[historical.length - 2];
          if (previous.views > 0) {
            growth24h =
              ((latest.views - previous.views) / previous.views) * 100;
          }
        }

        return {
          ...platformStats,
          growth24h: Math.round(growth24h * 100) / 100, // Round to 2 decimal places
          dateRange: {
            start: sortedDates[0] || null,
            end: sortedDates[sortedDates.length - 1] || null,
          },
        };
      },
    );

    // Calculate unique creators who have posted videos (including rejected ones)
    const creatorsWithVideos = new Set<string>();
    for (const video of allVideos) {
      // Use allVideos instead of videoAnalytics to include rejected videos
      const contract = contracts.find((c) => c._id === video.contractId);
      if (contract) {
        creatorsWithVideos.add(contract.creatorId);
      }
    }

    // Return both platform data and campaign summary with accurate creator counts
    return {
      platforms: platformResults.sort(
        (a, b) => b.currentViews - a.currentViews,
      ), // Sort by total views descending
      campaignSummary: {
        totalContracts: contracts.length, // Total creators signed up (440 in your case)
        creatorsWithVideos: creatorsWithVideos.size, // Creators who have posted videos (76 in your case)
        totalVideos: validVideos.length,
      },
    };
  },
});
