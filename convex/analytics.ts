import { ConvexError, v } from "convex/values";
import { Doc, Id } from "./_generated/dataModel";
import { api, internal } from "./_generated/api";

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
    statusFilter: v.optional(v.array(v.string())), // Array of statuses to include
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
    const allContracts = await ctx.db
      .query("creatorContracts")
      .withIndex("by_campaign", (q) => q.eq("campaignId", args.campaignId))
      .collect();

    // Filter contracts by date range if provided
    let contracts = allContracts;
    if (args.dateRange) {
      const { startDate, endDate } = args.dateRange;
      contracts = allContracts.filter(
        (contract) =>
          contract._creationTime >= startDate &&
          contract._creationTime <= endDate,
      );
    }

    // Get all videos for these contracts
    const allVideos: Doc<"contractVideos">[] = [];
    for (const contract of contracts) {
      const videos = await ctx.db
        .query("contractVideos")
        .withIndex("by_contract", (q) => q.eq("contractId", contract._id))
        .collect();
      allVideos.push(...videos);
    }

    // Filter videos by postDate if date range is provided (for video breakdown)
    let filteredVideos = allVideos;
    if (args.dateRange) {
      const { startDate, endDate } = args.dateRange;
      filteredVideos = allVideos.filter((video) => {
        if (!video.postDate) return false; // Exclude videos without postDate
        return video.postDate >= startDate && video.postDate <= endDate;
      });
    }

    // Filter videos by status if statusFilter is provided
    let validVideos = allVideos;
    if (args.statusFilter && args.statusFilter.length > 0) {
      validVideos = allVideos.filter((video) => {
        // Map video status to our filter categories
        let videoCategory = "";
        if (video.status === "approved") {
          videoCategory = "approved";
        } else if (video.status === "rejected") {
          videoCategory = "rejected";
        } else if (
          video.status === "ai_reviewing" ||
          video.status === "team_reviewing" ||
          video.status === "brand_reviewing" ||
          !video.status
        ) {
          videoCategory = "pending";
        }

        return args.statusFilter?.includes(videoCategory) ?? false;
      });
    } else {
      // Default behavior: exclude rejected videos if no filter is specified
      validVideos = allVideos.filter((video) => video.status !== "rejected");
    }

    // Get analytics data for all videos
    const videoAnalytics = new Map();
    for (const video of validVideos) {
      let analytics = await ctx.db
        .query("contractVideoAnalytics")
        .withIndex("by_contract_video", (q) =>
          q.eq("contractVideoId", video._id),
        )
        .collect();

      // Filter analytics by date range if provided (for video analytics charts)
      // Note: This filters analytics entries by their date, not video postDate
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

    // Calculate unique creators who have posted videos (using filtered videos for consistency)
    const creatorsWithVideos = new Set<string>();
    for (const video of filteredVideos) {
      // Use filteredVideos instead of allVideos to be consistent with date filter
      const contract = contracts.find((c) => c._id === video.contractId);
      if (contract) {
        creatorsWithVideos.add(contract.creatorId);
      }
    }

    // Calculate video breakdown by status (using filtered videos)
    const videoBreakdown = {
      all: { count: 0, percentage: 100, totalViews: 0, medianViews: 0 },
      approved: { count: 0, percentage: 0, totalViews: 0, medianViews: 0 },
      rejected: { count: 0, percentage: 0, totalViews: 0, medianViews: 0 },
      pending: { count: 0, percentage: 0, totalViews: 0, medianViews: 0 },
    };

    // Categorize videos by status (using filtered videos)
    const categorizedVideos = {
      all: filteredVideos,
      approved: filteredVideos.filter((v) => v.status === "approved"),
      rejected: filteredVideos.filter((v) => v.status === "rejected"),
      pending: filteredVideos.filter(
        (v) =>
          v.status === "ai_reviewing" ||
          v.status === "team_reviewing" ||
          v.status === "brand_reviewing" ||
          !v.status,
      ),
    };

    // Calculate metrics for each category
    for (const [category, videos] of Object.entries(categorizedVideos)) {
      const count = videos.length;
      const percentage =
        filteredVideos.length > 0
          ? Math.round((count / filteredVideos.length) * 100)
          : 0;
      const totalViews = videos.reduce((sum, v) => sum + (v.views || 0), 0);

      // Calculate median views
      const viewsArray = videos.map((v) => v.views || 0).sort((a, b) => a - b);
      let medianViews = 0;
      if (viewsArray.length > 0) {
        const middle = Math.floor(viewsArray.length / 2);
        medianViews =
          viewsArray.length % 2 === 0
            ? Math.round((viewsArray[middle - 1] + viewsArray[middle]) / 2)
            : viewsArray[middle];
      }

      videoBreakdown[category as keyof typeof videoBreakdown] = {
        count,
        percentage: category === "all" ? 100 : percentage,
        totalViews,
        medianViews,
      };
    }

    // Calculate creator sign-ups over time
    const creatorSignupData = new Map<string, number>();

    // Process contracts to get daily signup counts
    for (const contract of contracts) {
      const signupDate = new Date(contract._creationTime);
      signupDate.setHours(0, 0, 0, 0); // Normalize to start of day
      const dateKey = signupDate.toISOString().split("T")[0]; // YYYY-MM-DD format

      creatorSignupData.set(dateKey, (creatorSignupData.get(dateKey) || 0) + 1);
    }

    // Convert to array format for charting, sorted by date
    const signupChartData = Array.from(creatorSignupData.entries())
      .map(([date, count]) => ({ date, signups: count }))
      .sort((a, b) => a.date.localeCompare(b.date));

    // Calculate cumulative signups for additional insight
    let cumulativeSignups = 0;
    const signupChartDataWithCumulative = signupChartData.map((entry) => {
      cumulativeSignups += entry.signups;
      return {
        ...entry,
        cumulativeSignups,
      };
    });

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
      campaign,
      videoBreakdown,
      creatorSignups: signupChartDataWithCumulative,
    };
  },
});

export const getCampaignLeaderboard = query({
  args: {
    campaignId: v.id("campaigns"),
    limit: v.optional(v.number()),
    statusFilter: v.optional(v.array(v.string())), // Array of statuses to include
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

    // Get creator stats
    const creatorStats = new Map();

    for (const contract of contracts) {
      // Get videos for this contract
      let videos = await ctx.db
        .query("contractVideos")
        .withIndex("by_contract", (q) => q.eq("contractId", contract._id))
        .collect();

      // Apply status filter if provided
      if (args.statusFilter && args.statusFilter.length > 0) {
        videos = videos.filter((video) => {
          // Map video status to our filter categories
          let videoCategory = "";
          if (video.status === "approved") {
            videoCategory = "approved";
          } else if (video.status === "rejected") {
            videoCategory = "rejected";
          } else if (
            video.status === "ai_reviewing" ||
            video.status === "team_reviewing" ||
            video.status === "brand_reviewing" ||
            !video.status
          ) {
            videoCategory = "pending";
          }

          return args.statusFilter?.includes(videoCategory) ?? false;
        });
      } else {
        // Default behavior: exclude rejected videos if no filter is specified
        videos = videos.filter((video) => video.status !== "rejected");
      }

      if (videos.length === 0) continue; // Skip creators with no videos

      // Get creator info
      const creator = await ctx.db.get(contract.creatorId);
      if (!creator) continue;

      const user = await ctx.db.get(creator.userId);
      if (!user) continue;

      // Calculate totals
      const totalViews = videos.reduce((sum, v) => sum + (v.views || 0), 0);
      const totalLikes = videos.reduce((sum, v) => sum + (v.likes || 0), 0);

      creatorStats.set(contract.creatorId, {
        creatorId: contract.creatorId,
        name: user.name || "Unknown Creator",
        avatarUrl: user.image || "/default-avatar.png",
        totalViews,
        totalLikes,
        totalVideos: videos.length,
      });
    }

    // Convert to array and sort by total views
    const leaderboard = Array.from(creatorStats.values())
      .sort((a, b) => b.totalViews - a.totalViews)
      .slice(0, args.limit || 10);

    return leaderboard;
  },
});

export const getCampaignTopVideos = query({
  args: {
    campaignId: v.id("campaigns"),
    limit: v.optional(v.number()),
    statusFilter: v.optional(v.array(v.string())), // Array of statuses to include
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

    // Get all videos for this campaign based on status filter
    const allVideos: Doc<"contractVideos">[] = [];
    const creatorMap = new Map();

    for (const contract of contracts) {
      let videos = await ctx.db
        .query("contractVideos")
        .withIndex("by_contract", (q) => q.eq("contractId", contract._id))
        .collect();

      // Apply status filter if provided
      if (args.statusFilter && args.statusFilter.length > 0) {
        videos = videos.filter((video) => {
          // Map video status to our filter categories
          let videoCategory = "";
          if (video.status === "approved") {
            videoCategory = "approved";
          } else if (video.status === "rejected") {
            videoCategory = "rejected";
          } else if (
            video.status === "ai_reviewing" ||
            video.status === "team_reviewing" ||
            video.status === "brand_reviewing" ||
            !video.status
          ) {
            videoCategory = "pending";
          }

          return args.statusFilter?.includes(videoCategory) ?? false;
        });
      } else {
        // Default behavior: only show approved videos if no filter is specified
        videos = videos.filter((video) => video.status === "approved");
      }

      // Get creator info
      const creator = await ctx.db.get(contract.creatorId);
      if (creator) {
        const user = await ctx.db.get(creator.userId);

        // Get creator's auth tokens to calculate follower counts by platform
        const authTokens = await ctx.db
          .query("creatorAuthTokens")
          .withIndex("by_creator", (q) => q.eq("creatorId", contract.creatorId))
          .first();

        // Pre-calculate follower counts for each platform (don't expose auth tokens)
        const followerCounts = {
          tiktok: authTokens?.tiktok?.[0]?.followerCount || 0,
          instagram: authTokens?.instagram?.[0]?.followerCount || 0,
          youtube: authTokens?.youtube?.[0]?.followerCount || 0,
        };

        if (user) {
          creatorMap.set(contract.creatorId, {
            name: user.name || "Unknown Creator",
            avatarUrl: user.image || "/default-avatar.png",
            followerCounts, // Store only the calculated numbers, not auth tokens
          });
        }
      }

      for (const video of videos) {
        allVideos.push({
          ...video,
          creatorId: contract.creatorId,
        });
      }
    }

    // Calculate median views
    const viewCounts = allVideos.map((v) => v.views || 0).sort((a, b) => a - b);
    const medianViews =
      viewCounts.length > 0
        ? viewCounts.length % 2 === 0
          ? (viewCounts[Math.floor(viewCounts.length / 2) - 1] +
              viewCounts[Math.floor(viewCounts.length / 2)]) /
            2
          : viewCounts[Math.floor(viewCounts.length / 2)]
        : 0;

    // Sort videos by views and take top N
    const topVideos = allVideos
      .sort((a, b) => (b.views || 0) - (a.views || 0))
      .slice(0, args.limit || 5)
      .map((video, index) => {
        const creatorData = creatorMap.get(video.creatorId);
        const medianMultiplier =
          medianViews > 0 ? (video.views || 0) / medianViews : 0;

        // Get follower count based on video platform
        let followerCount = 0;
        if (creatorData?.followerCounts) {
          const platform = video.platform?.toLowerCase();

          if (platform === "tiktok" && creatorData.followerCounts.tiktok > 0) {
            // Get the first TikTok account's follower count
            followerCount = creatorData.followerCounts.tiktok;
          } else if (
            platform === "instagram" &&
            creatorData.followerCounts.instagram > 0
          ) {
            // Get the first Instagram account's follower count
            followerCount = creatorData.followerCounts.instagram;
          } else if (
            platform === "youtube" &&
            creatorData.followerCounts.youtube > 0
          ) {
            // Get the first YouTube account's follower count
            followerCount = creatorData.followerCounts.youtube;
          }
        }

        return {
          rank: index + 1,
          videoId: video._id,
          title: video.title || "Untitled Video",
          url: video.url,
          views: video.views || 0,
          likes: video.likes || 0,
          platform: video.platform || "unknown",
          postDate: video.postDate,
          medianMultiplier: Math.round(medianMultiplier * 10) / 10, // Round to 1 decimal
          creatorId: video.creatorId, // Add creatorId for linking
          creator: {
            name: creatorData?.name || "Unknown Creator",
            avatarUrl: creatorData?.avatarUrl || "/default-avatar.png",
            followers: followerCount,
          },
        };
      });

    return {
      videos: topVideos,
      medianViews,
      totalVideos: allVideos.length,
    };
  },
});

// Analytics queries for multiple campaigns (for static dashboard)
export const getMultipleCampaignsVideoAnalytics = query({
  args: {
    campaignIds: v.array(v.id("campaigns")),
    dateRange: v.optional(
      v.object({
        startDate: v.number(),
        endDate: v.number(),
      }),
    ),
  },
  handler: async (ctx, args) => {
    const startTime = Date.now();
    console.log(`[PERF] getMultipleCampaignsVideoAnalytics started`);

    // Get all contracts for all selected campaigns (or all if empty)
    const contractStartTime = Date.now();
    const allContracts: Doc<"creatorContracts">[] = [];
    if (args.campaignIds.length === 0) {
      // "All" option - get all contracts
      const allContractsQuery = await ctx.db
        .query("creatorContracts")
        .collect();
      allContracts.push(...allContractsQuery);
    } else {
      for (const campaignId of args.campaignIds) {
        const contracts = await ctx.db
          .query("creatorContracts")
          .withIndex("by_campaign", (q) => q.eq("campaignId", campaignId))
          .collect();
        allContracts.push(...contracts);
      }
    }
    console.log(
      `[PERF] Contracts query took ${Date.now() - contractStartTime}ms, found ${allContracts.length} contracts`,
    );

    // Get all approved videos for these contracts - OPTIMIZED: query per contract using index
    const videoStartTime = Date.now();
    const allVideos: Doc<"contractVideos">[] = [];

    // Query videos per contract using by_contract_and_status index (much faster than fetching all)
    // Batch queries in parallel for better performance
    const videoQueries = allContracts.map(async (contract) => {
      const videos = await ctx.db
        .query("contractVideos")
        .withIndex("by_contract_and_status", (q) =>
          q.eq("contractId", contract._id).eq("status", "approved"),
        )
        .collect();

      // Filter by dateRange if provided (based on postDate)
      if (args.dateRange) {
        return videos.filter((video) => {
          if (!video.postDate) return false;
          return (
            video.postDate >= args.dateRange!.startDate &&
            video.postDate <= args.dateRange!.endDate
          );
        });
      }
      return videos;
    });

    const videoArrays = await Promise.all(videoQueries);
    for (const videos of videoArrays) {
      allVideos.push(...videos);
    }
    console.log(
      `[PERF] Videos query took ${Date.now() - videoStartTime}ms, found ${allVideos.length} videos`,
    );

    // Get analytics data for all videos - OPTIMIZED: batch fetch instead of N+1 queries
    const analyticsStartTime = Date.now();
    const videoAnalytics = new Map();

    // Batch fetch all analytics in parallel
    const analyticsQueries = allVideos.map(async (video) => {
      const analytics = await ctx.db
        .query("contractVideoAnalytics")
        .withIndex("by_contract_video", (q) =>
          q.eq("contractVideoId", video._id),
        )
        .collect();

      // Sort by date
      analytics.sort((a, b) => a.date - b.date);

      return {
        videoId: video._id,
        video,
        analytics,
      };
    });

    const analyticsResults = await Promise.all(analyticsQueries);
    for (const result of analyticsResults) {
      videoAnalytics.set(result.videoId, {
        video: result.video,
        analytics: result.analytics,
      });
    }
    console.log(
      `[PERF] Analytics query took ${Date.now() - analyticsStartTime}ms for ${allVideos.length} videos`,
    );

    // Group by platform and calculate aggregated metrics
    const platformData = new Map();
    const allDates = new Set<string>();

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
          historicalData: [],
        });
      }
    }

    // Calculate historical aggregated data for each platform
    for (const date of sortedDates) {
      const platformTotals = new Map();

      for (const { video, analytics } of Array.from(videoAnalytics.values())) {
        const platform = video.platform || "unknown";
        const dateKey = date; // date is already a string in YYYY-MM-DD format

        // Find the latest analytics entry up to this date
        const relevantAnalytics = analytics.filter(
          (a: Doc<"contractVideoAnalytics">) =>
            new Date(a.date).toISOString().split("T")[0] <= dateKey,
        );

        if (relevantAnalytics.length > 0) {
          const latestAnalytics =
            relevantAnalytics[relevantAnalytics.length - 1];

          if (!platformTotals.has(platform)) {
            platformTotals.set(platform, {
              views: 0,
              likes: 0,
              comments: 0,
              shares: 0,
              videosWithData: new Set(),
            });
          }

          const totals = platformTotals.get(platform);
          totals.views += latestAnalytics.views || 0;
          totals.likes += latestAnalytics.likes || 0;
          totals.comments += latestAnalytics.comments || 0;
          totals.shares += latestAnalytics.shares || 0;
          totals.videosWithData.add(video._id);
        }
      }

      // Update historical data for each platform
      for (const [platform, totals] of platformTotals.entries()) {
        if (!platformData.has(platform)) {
          platformData.set(platform, {
            platform,
            totalVideos: 0,
            currentViews: 0,
            currentLikes: 0,
            currentComments: 0,
            currentShares: 0,
            videos: [],
            historicalData: [],
          });
        }

        const platformInfo = platformData.get(platform);
        platformInfo.historicalData.push({
          date,
          views: totals.views,
          likes: totals.likes,
          comments: totals.comments,
          shares: totals.shares,
          videosWithData: totals.videosWithData.size,
        });
      }
    }

    // Calculate current totals and add videos
    const platformResults = [];
    for (const [platform, platformInfo] of platformData.entries()) {
      const latestData =
        platformInfo.historicalData[platformInfo.historicalData.length - 1];
      platformResults.push({
        platform,
        totalVideos: platformInfo.videos.length,
        currentViews: latestData ? latestData.views : 0,
        currentLikes: latestData ? latestData.likes : 0,
        currentComments: latestData ? latestData.comments : 0,
        currentShares: latestData ? latestData.shares : 0,
        videos: platformInfo.videos,
        historicalData: platformInfo.historicalData,
      });
    }

    const totalTime = Date.now() - startTime;
    console.log(
      `[PERF] getMultipleCampaignsVideoAnalytics completed in ${totalTime}ms`,
    );

    return {
      platforms: platformResults.sort(
        (a, b) => b.currentViews - a.currentViews,
      ),
    };
  },
});

export const getMultipleCampaignsLeaderboard = query({
  args: {
    campaignIds: v.array(v.id("campaigns")),
    limit: v.optional(v.number()),
    dateRange: v.optional(
      v.object({
        startDate: v.number(),
        endDate: v.number(),
      }),
    ),
  },
  handler: async (ctx, args) => {
    // Get all contracts for all selected campaigns (or all if empty)
    const allContracts: Doc<"creatorContracts">[] = [];
    if (args.campaignIds.length === 0) {
      // "All" option - get all contracts
      const allContractsQuery = await ctx.db
        .query("creatorContracts")
        .collect();
      allContracts.push(...allContractsQuery);
    } else {
      for (const campaignId of args.campaignIds) {
        const contracts = await ctx.db
          .query("creatorContracts")
          .withIndex("by_campaign", (q) => q.eq("campaignId", campaignId))
          .collect();
        allContracts.push(...contracts);
      }
    }

    // OPTIMIZED: Single query for all videos instead of N queries
    const contractIdsSet = new Set(allContracts.map((c) => c._id));
    // Note: Can't query by status alone with this index, so we query all videos and filter
    const allVideosQuery = await ctx.db.query("contractVideos").collect();
    const allApprovedVideos = allVideosQuery.filter(
      (v) => v.status === "approved",
    );

    // Filter by contractId and dateRange in memory
    const videosByContract = new Map<
      Id<"creatorContracts">,
      Doc<"contractVideos">[]
    >();
    for (const video of allApprovedVideos) {
      if (!contractIdsSet.has(video.contractId)) {
        continue;
      }

      // Filter by dateRange if provided
      if (args.dateRange && video.postDate) {
        if (
          video.postDate < args.dateRange.startDate ||
          video.postDate > args.dateRange.endDate
        ) {
          continue;
        }
      }

      const existing = videosByContract.get(video.contractId) || [];
      existing.push(video);
      videosByContract.set(video.contractId, existing);
    }

    // OPTIMIZED: Batch fetch creators and users
    const uniqueCreatorIds = new Set(allContracts.map((c) => c.creatorId));
    const creators = await Promise.all(
      Array.from(uniqueCreatorIds).map((id) => ctx.db.get(id)),
    );
    const userIds = creators
      .filter((c): c is Doc<"creators"> => c !== null)
      .map((c) => c.userId);
    const users = await Promise.all(userIds.map((id) => ctx.db.get(id)));
    const creatorMap = new Map(
      creators
        .filter((c): c is Doc<"creators"> => c !== null)
        .map((c, i) => [c._id, { creator: c, user: users[i] }]),
    );

    // Get creator stats
    const creatorStats = new Map();

    for (const contract of allContracts) {
      const filteredVideos = videosByContract.get(contract._id) || [];

      if (filteredVideos.length === 0) continue; // Skip creators with no videos

      // Get creator info from cache
      const cached = creatorMap.get(contract.creatorId);
      if (!cached) continue;
      const { creator, user } = cached;
      if (!creator || !user) continue;

      // Calculate totals
      const totalViews = filteredVideos.reduce(
        (sum, v) => sum + (v.views || 0),
        0,
      );
      const totalLikes = filteredVideos.reduce(
        (sum, v) => sum + (v.likes || 0),
        0,
      );

      // Aggregate stats per creator (in case they have multiple contracts)
      if (creatorStats.has(contract.creatorId)) {
        const existing = creatorStats.get(contract.creatorId);
        existing.totalViews += totalViews;
        existing.totalLikes += totalLikes;
        existing.totalVideos += filteredVideos.length;
      } else {
        creatorStats.set(contract.creatorId, {
          creatorId: contract.creatorId,
          name: user.name || "Unknown Creator",
          avatarUrl: user.image || "/default-avatar.png",
          totalViews,
          totalLikes,
          totalVideos: filteredVideos.length,
        });
      }
    }

    // Convert to array and sort by total views
    const leaderboard = Array.from(creatorStats.values())
      .sort((a, b) => b.totalViews - a.totalViews)
      .slice(0, args.limit || 20);

    return leaderboard;
  },
});

export const getMultipleCampaignsTopVideos = query({
  args: {
    campaignIds: v.array(v.id("campaigns")),
    limit: v.optional(v.number()),
    dateRange: v.optional(
      v.object({
        startDate: v.number(),
        endDate: v.number(),
      }),
    ),
  },
  handler: async (ctx, args) => {
    // Get all contracts for all selected campaigns (or all if empty)
    const allContracts: Doc<"creatorContracts">[] = [];
    if (args.campaignIds.length === 0) {
      // "All" option - get all contracts
      const allContractsQuery = await ctx.db
        .query("creatorContracts")
        .collect();
      allContracts.push(...allContractsQuery);
    } else {
      for (const campaignId of args.campaignIds) {
        const contracts = await ctx.db
          .query("creatorContracts")
          .withIndex("by_campaign", (q) => q.eq("campaignId", campaignId))
          .collect();
        allContracts.push(...contracts);
      }
    }

    // OPTIMIZED: Single query for all videos instead of N queries
    const contractIdsSet = new Set(allContracts.map((c) => c._id));
    // Note: Can't query by status alone with this index, so we query all videos and filter
    const allVideosQuery = await ctx.db.query("contractVideos").collect();
    const allApprovedVideos = allVideosQuery.filter(
      (v) => v.status === "approved",
    );

    // Filter by contractId and dateRange in memory
    const allVideos: Doc<"contractVideos">[] = [];
    for (const video of allApprovedVideos) {
      if (!contractIdsSet.has(video.contractId)) {
        continue;
      }

      // Filter by dateRange if provided
      if (args.dateRange && video.postDate) {
        if (
          video.postDate < args.dateRange.startDate ||
          video.postDate > args.dateRange.endDate
        ) {
          continue;
        }
      }
      allVideos.push(video);
    }

    // OPTIMIZED: Batch fetch creators, users, and auth tokens
    const uniqueCreatorIds = new Set(allContracts.map((c) => c.creatorId));
    const creators = await Promise.all(
      Array.from(uniqueCreatorIds).map((id) => ctx.db.get(id)),
    );
    const userIds = creators
      .filter((c): c is Doc<"creators"> => c !== null)
      .map((c) => c.userId);
    const users = await Promise.all(userIds.map((id) => ctx.db.get(id)));

    const creatorMap = new Map();
    for (let i = 0; i < creators.length; i++) {
      const creator = creators[i];
      if (!creator) continue;
      const user = users[i];
      if (!user) continue;

      // Get creator's auth tokens to calculate follower counts by platform
      const authTokens = await ctx.db
        .query("creatorAuthTokens")
        .withIndex("by_creator", (q) => q.eq("creatorId", creator._id))
        .first();

      // Pre-calculate follower counts for each platform (don't expose auth tokens)
      const followerCounts = {
        tiktok: authTokens?.tiktok?.[0]?.followerCount || 0,
        instagram: authTokens?.instagram?.[0]?.followerCount || 0,
        youtube: authTokens?.youtube?.[0]?.followerCount || 0,
      };

      creatorMap.set(creator._id, {
        name: user.name || "Unknown Creator",
        avatarUrl: user.image || "/default-avatar.png",
        followerCounts,
      });
    }

    // Calculate median views
    const viewCounts = allVideos
      .map((v) => v.views || 0)
      .filter((views) => views > 0)
      .sort((a, b) => a - b);

    const medianViews =
      viewCounts.length > 0
        ? viewCounts.length % 2 === 0
          ? (viewCounts[Math.floor(viewCounts.length / 2) - 1] +
              viewCounts[Math.floor(viewCounts.length / 2)]) /
            2
          : viewCounts[Math.floor(viewCounts.length / 2)]
        : 0;

    // Sort videos by views and take top N
    const topVideos = allVideos
      .sort((a, b) => (b.views || 0) - (a.views || 0))
      .slice(0, args.limit || 5)
      .map((video, index) => {
        const creatorData = creatorMap.get(video.creatorId);
        const medianMultiplier =
          medianViews > 0 ? (video.views || 0) / medianViews : 0;

        // Get follower count based on video platform
        let followerCount = 0;
        if (creatorData?.followerCounts) {
          const platform = video.platform?.toLowerCase();

          if (platform === "tiktok" && creatorData.followerCounts.tiktok > 0) {
            followerCount = creatorData.followerCounts.tiktok;
          } else if (
            platform === "instagram" &&
            creatorData.followerCounts.instagram > 0
          ) {
            followerCount = creatorData.followerCounts.instagram;
          } else if (
            platform === "youtube" &&
            creatorData.followerCounts.youtube > 0
          ) {
            followerCount = creatorData.followerCounts.youtube;
          }
        }

        return {
          rank: index + 1,
          videoId: video._id,
          title: video.title || "Untitled Video",
          url: video.url,
          views: video.views || 0,
          likes: video.likes || 0,
          platform: video.platform || "unknown",
          postDate: video.postDate,
          medianMultiplier: Math.round(medianMultiplier * 10) / 10,
          creatorId: video.creatorId,
          creator: {
            name: creatorData?.name || "Unknown Creator",
            avatarUrl: creatorData?.avatarUrl || "/default-avatar.png",
            followers: followerCount,
          },
        };
      });

    return {
      videos: topVideos,
      medianViews,
      totalVideos: allVideos.length,
    };
  },
});

// Analytics queries for creators (across all campaigns)
export const getCreatorsVideoAnalytics = query({
  args: {
    creatorIds: v.array(v.id("creators")),
    dateRange: v.optional(
      v.object({
        startDate: v.number(),
        endDate: v.number(),
      }),
    ),
  },
  handler: async (ctx, args) => {
    // Get all contracts for the selected creators (across all campaigns)
    // If empty array, get all contracts
    const allContracts: Doc<"creatorContracts">[] = [];
    if (args.creatorIds.length === 0) {
      // "All" option - get all contracts
      const allContractsQuery = await ctx.db
        .query("creatorContracts")
        .collect();
      allContracts.push(...allContractsQuery);
    } else {
      for (const creatorId of args.creatorIds) {
        const contracts = await ctx.db
          .query("creatorContracts")
          .withIndex("by_creator", (q) => q.eq("creatorId", creatorId))
          .collect();
        allContracts.push(...contracts);
      }
    }

    // Get all approved videos for these contracts - OPTIMIZED: single query instead of N queries
    const contractIdsSet = new Set(allContracts.map((c) => c._id));

    // Note: Can't query by status alone with this index, so we query all videos and filter
    const allVideosQuery = await ctx.db.query("contractVideos").collect();
    const allApprovedVideos = allVideosQuery.filter(
      (v) => v.status === "approved",
    );

    // Filter by contractId and dateRange in memory (much faster than N queries)
    const allVideos: Doc<"contractVideos">[] = [];
    for (const video of allApprovedVideos) {
      // Filter by contractId
      if (!contractIdsSet.has(video.contractId)) {
        continue;
      }

      // Filter by dateRange if provided
      if (args.dateRange && video.postDate) {
        if (
          video.postDate < args.dateRange.startDate ||
          video.postDate > args.dateRange.endDate
        ) {
          continue;
        }
      }
      allVideos.push(video);
    }

    // Use the same logic as getMultipleCampaignsVideoAnalytics
    const videoAnalytics = new Map();
    for (const video of allVideos) {
      const analytics = await ctx.db
        .query("contractVideoAnalytics")
        .withIndex("by_contract_video", (q) =>
          q.eq("contractVideoId", video._id),
        )
        .collect();

      analytics.sort((a, b) => a.date - b.date);

      videoAnalytics.set(video._id, {
        video,
        analytics,
      });
    }

    // Group by platform and calculate aggregated metrics
    const platformData = new Map();
    const allDates = new Set<string>();

    for (const { analytics } of Array.from(videoAnalytics.values())) {
      for (const entry of analytics) {
        const dateKey = new Date(entry.date).toISOString().split("T")[0];
        allDates.add(dateKey);
      }
    }

    const sortedDates = Array.from(allDates).sort();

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
          historicalData: [],
        });
      }
    }

    for (const date of sortedDates) {
      const platformTotals = new Map();

      for (const { video, analytics } of Array.from(videoAnalytics.values())) {
        const platform = video.platform || "unknown";
        const dateKey = date;

        const relevantAnalytics = analytics.filter(
          (a: Doc<"contractVideoAnalytics">) =>
            new Date(a.date).toISOString().split("T")[0] <= dateKey,
        );

        if (relevantAnalytics.length > 0) {
          const latestAnalytics =
            relevantAnalytics[relevantAnalytics.length - 1];

          if (!platformTotals.has(platform)) {
            platformTotals.set(platform, {
              views: 0,
              likes: 0,
              comments: 0,
              shares: 0,
              videosWithData: new Set(),
            });
          }

          const totals = platformTotals.get(platform);
          totals.views += latestAnalytics.views || 0;
          totals.likes += latestAnalytics.likes || 0;
          totals.comments += latestAnalytics.comments || 0;
          totals.shares += latestAnalytics.shares || 0;
          totals.videosWithData.add(video._id);
        }
      }

      for (const [platform, totals] of platformTotals.entries()) {
        if (!platformData.has(platform)) {
          platformData.set(platform, {
            platform,
            totalVideos: 0,
            currentViews: 0,
            currentLikes: 0,
            currentComments: 0,
            currentShares: 0,
            videos: [],
            historicalData: [],
          });
        }

        const platformInfo = platformData.get(platform);
        platformInfo.historicalData.push({
          date,
          views: totals.views,
          likes: totals.likes,
          comments: totals.comments,
          shares: totals.shares,
          videosWithData: totals.videosWithData.size,
        });
      }
    }

    const platformResults = [];
    for (const [platform, platformInfo] of platformData.entries()) {
      const latestData =
        platformInfo.historicalData[platformInfo.historicalData.length - 1];
      platformResults.push({
        platform,
        totalVideos: platformInfo.videos.length,
        currentViews: latestData ? latestData.views : 0,
        currentLikes: latestData ? latestData.likes : 0,
        currentComments: latestData ? latestData.comments : 0,
        currentShares: latestData ? latestData.shares : 0,
        videos: platformInfo.videos,
        historicalData: platformInfo.historicalData,
      });
    }

    return {
      platforms: platformResults.sort(
        (a, b) => b.currentViews - a.currentViews,
      ),
    };
  },
});

// Analytics queries for tags
export const getTagsVideoAnalytics = query({
  args: {
    tags: v.array(v.string()),
    dateRange: v.optional(
      v.object({
        startDate: v.number(),
        endDate: v.number(),
      }),
    ),
  },
  handler: async (
    ctx,
    args,
  ): Promise<{
    platforms: Array<{
      platform: string;
      totalVideos: number;
      currentViews: number;
      currentLikes: number;
      currentComments: number;
      currentShares: number;
      videos: unknown[];
      historicalData: Array<{
        date: string;
        views: number;
        likes: number;
        comments: number;
        shares: number;
        videosWithData: number;
      }>;
    }>;
  }> => {
    // Map tag names to creator filters
    const creatorIds = new Set<Id<"creators">>();

    // If empty tags array, get all creators (for "All" option)
    if (args.tags.length === 0) {
      const allCreators = await ctx.db.query("creators").collect();
      for (const creator of allCreators) {
        creatorIds.add(creator._id);
      }
    } else {
      if (args.tags.includes("UGC Accelerator")) {
        const ugcAcceleratorCreators = await ctx.db
          .query("creators")
          .withIndex("by_isUGCAcceleratorMember", (q) =>
            q.eq("isUGCAcceleratorMember", true),
          )
          .collect();
        for (const creator of ugcAcceleratorCreators) {
          creatorIds.add(creator._id);
        }
      }
      // Handle Creator Partner tag
      if (args.tags.includes("Creator Partner")) {
        const creatorPartnerCreators = await ctx.db
          .query("creators")
          .withIndex("by_isCreatorPartner", (q) =>
            q.eq("isCreatorPartner", true),
          )
          .collect();
        for (const creator of creatorPartnerCreators) {
          creatorIds.add(creator._id);
        }
      }
      // Handle CiR tag
      if (args.tags.includes("CiR")) {
        const ciRCreators = await ctx.db
          .query("creators")
          .withIndex("by_isCiR", (q) => q.eq("isCiR", true))
          .collect();
        for (const creator of ciRCreators) {
          creatorIds.add(creator._id);
        }
      }
    }

    // Reuse the creators analytics query
    return await ctx.runQuery(api.analytics.getCreatorsVideoAnalytics, {
      creatorIds: Array.from(creatorIds),
      dateRange: args.dateRange,
    });
  },
});

// Leaderboard for creators
export const getCreatorsLeaderboard = query({
  args: {
    creatorIds: v.array(v.id("creators")),
    limit: v.optional(v.number()),
    dateRange: v.optional(
      v.object({
        startDate: v.number(),
        endDate: v.number(),
      }),
    ),
  },
  handler: async (ctx, args) => {
    // Get all contracts for the selected creators (or all if empty)
    const allContracts: Doc<"creatorContracts">[] = [];
    if (args.creatorIds.length === 0) {
      // "All" option - get all contracts
      const allContractsQuery = await ctx.db
        .query("creatorContracts")
        .collect();
      allContracts.push(...allContractsQuery);
    } else {
      for (const creatorId of args.creatorIds) {
        const contracts = await ctx.db
          .query("creatorContracts")
          .withIndex("by_creator", (q) => q.eq("creatorId", creatorId))
          .collect();
        allContracts.push(...contracts);
      }
    }

    // OPTIMIZED: Single query for all videos instead of N queries
    const contractIdsSet = new Set(allContracts.map((c) => c._id));
    // Note: Can't query by status alone with this index, so we query all videos and filter
    const allVideosQuery = await ctx.db.query("contractVideos").collect();
    const allApprovedVideos = allVideosQuery.filter(
      (v) => v.status === "approved",
    );

    // Filter by contractId and dateRange in memory
    const videosByContract = new Map<
      Id<"creatorContracts">,
      Doc<"contractVideos">[]
    >();
    for (const video of allApprovedVideos) {
      if (!contractIdsSet.has(video.contractId)) {
        continue;
      }

      // Filter by dateRange if provided
      if (args.dateRange && video.postDate) {
        if (
          video.postDate < args.dateRange.startDate ||
          video.postDate > args.dateRange.endDate
        ) {
          continue;
        }
      }

      const existing = videosByContract.get(video.contractId) || [];
      existing.push(video);
      videosByContract.set(video.contractId, existing);
    }

    // OPTIMIZED: Batch fetch creators and users
    const uniqueCreatorIds = new Set(allContracts.map((c) => c.creatorId));
    const creators = await Promise.all(
      Array.from(uniqueCreatorIds).map((id) => ctx.db.get(id)),
    );
    const userIds = creators
      .filter((c): c is Doc<"creators"> => c !== null)
      .map((c) => c.userId);
    const users = await Promise.all(userIds.map((id) => ctx.db.get(id)));
    const creatorUserMap = new Map(
      creators
        .filter((c): c is Doc<"creators"> => c !== null)
        .map((c, i) => [c._id, { creator: c, user: users[i] }]),
    );

    // Get creator stats
    const creatorStats = new Map();

    for (const contract of allContracts) {
      const filteredVideos = videosByContract.get(contract._id) || [];

      if (filteredVideos.length === 0) continue;

      // Get creator info from cache
      const cached = creatorUserMap.get(contract.creatorId);
      if (!cached) continue;
      const { creator, user } = cached;
      if (!creator || !user) continue;

      const avatarUrl = await ctx.runQuery(internal.helpers.getUserAvatar, {
        ...user,
      });

      const stats = creatorStats.get(creator._id) || {
        creatorId: creator._id,
        name: user.name || "Unknown Creator",
        avatarUrl: avatarUrl || undefined,
        totalViews: 0,
        totalLikes: 0,
        totalVideos: 0,
      };

      for (const video of filteredVideos) {
        stats.totalViews += video.views || 0;
        stats.totalLikes += video.likes || 0;
        stats.totalVideos += 1;
      }

      creatorStats.set(creator._id, stats);
    }

    const leaderboard = Array.from(creatorStats.values())
      .sort((a, b) => b.totalViews - a.totalViews)
      .slice(0, args.limit || 20);

    return leaderboard;
  },
});

// Top videos for creators
export const getCreatorsTopVideos = query({
  args: {
    creatorIds: v.array(v.id("creators")),
    limit: v.optional(v.number()),
    dateRange: v.optional(
      v.object({
        startDate: v.number(),
        endDate: v.number(),
      }),
    ),
  },
  handler: async (ctx, args) => {
    // Get all contracts for the selected creators (or all if empty)
    const allContracts: Doc<"creatorContracts">[] = [];
    if (args.creatorIds.length === 0) {
      // "All" option - get all contracts
      const allContractsQuery = await ctx.db
        .query("creatorContracts")
        .collect();
      allContracts.push(...allContractsQuery);
    } else {
      for (const creatorId of args.creatorIds) {
        const contracts = await ctx.db
          .query("creatorContracts")
          .withIndex("by_creator", (q) => q.eq("creatorId", creatorId))
          .collect();
        allContracts.push(...contracts);
      }
    }

    // OPTIMIZED: Single query for all videos instead of N queries
    const contractIdsSet = new Set(allContracts.map((c) => c._id));
    // Note: Can't query by status alone with this index, so we query all videos and filter
    const allVideosQuery = await ctx.db.query("contractVideos").collect();
    const allApprovedVideos = allVideosQuery.filter(
      (v) => v.status === "approved",
    );

    // Filter by contractId and dateRange in memory
    const allVideos: Doc<"contractVideos">[] = [];
    for (const video of allApprovedVideos) {
      if (!contractIdsSet.has(video.contractId)) {
        continue;
      }

      // Filter by dateRange if provided
      if (args.dateRange && video.postDate) {
        if (
          video.postDate < args.dateRange.startDate ||
          video.postDate > args.dateRange.endDate
        ) {
          continue;
        }
      }
      allVideos.push(video);
    }

    // OPTIMIZED: Batch fetch creators and users
    const uniqueCreatorIds = new Set(allContracts.map((c) => c.creatorId));
    const creators = await Promise.all(
      Array.from(uniqueCreatorIds).map((id) => ctx.db.get(id)),
    );
    const userIds = creators
      .filter((c): c is Doc<"creators"> => c !== null)
      .map((c) => c.userId);
    const users = await Promise.all(userIds.map((id) => ctx.db.get(id)));

    const creatorMap = new Map();
    for (let i = 0; i < creators.length; i++) {
      const creator = creators[i];
      if (!creator) continue;
      const user = users[i];
      if (!user) continue;

      const avatarUrl = await ctx.runQuery(internal.helpers.getUserAvatar, {
        ...user,
      });

      creatorMap.set(creator._id, {
        creatorId: creator._id,
        name: user.name || "Unknown Creator",
        avatarUrl: avatarUrl || undefined,
        followers: 0,
      });
    }

    // Calculate median views
    const views = allVideos.map((v) => v.views || 0).sort((a, b) => a - b);
    const medianViews =
      views.length > 0
        ? views.length % 2 === 0
          ? (views[views.length / 2 - 1] + views[views.length / 2]) / 2
          : views[Math.floor(views.length / 2)]
        : 0;

    // Sort by views and get top videos
    const topVideos = allVideos
      .map((video) => ({
        videoId: video._id,
        title: video.title || "Untitled",
        url: video.url || "",
        views: video.views || 0,
        platform: video.platform || "unknown",
        creator: creatorMap.get(video.creatorId) || {
          creatorId: video.creatorId,
          name: "Unknown Creator",
          avatarUrl: undefined,
          followers: 0,
        },
        medianMultiplier:
          medianViews > 0 ? (video.views || 0) / medianViews : 0,
      }))
      .sort((a, b) => b.views - a.views)
      .slice(0, args.limit || 5)
      .map((video, index) => ({
        ...video,
        rank: index + 1,
      }));

    return {
      videos: topVideos,
      medianViews,
      totalVideos: allVideos.length,
    };
  },
});

// Similar queries for tags (reusing creator logic)
export const getTagsLeaderboard = query({
  args: {
    tags: v.array(v.string()),
    limit: v.optional(v.number()),
    dateRange: v.optional(
      v.object({
        startDate: v.number(),
        endDate: v.number(),
      }),
    ),
  },
  handler: async (
    ctx,
    args,
  ): Promise<
    Array<{
      creatorId: Id<"creators">;
      name: string;
      avatarUrl: string | undefined;
      totalViews: number;
      totalLikes: number;
      totalVideos: number;
    }>
  > => {
    const creatorIds = new Set<Id<"creators">>();

    // If empty tags array, get all creators (for "All" option)
    if (args.tags.length === 0) {
      const allCreators = await ctx.db.query("creators").collect();
      for (const creator of allCreators) {
        creatorIds.add(creator._id);
      }
    } else {
      if (args.tags.includes("UGC Accelerator")) {
        const ugcAcceleratorCreators = await ctx.db
          .query("creators")
          .withIndex("by_isUGCAcceleratorMember", (q) =>
            q.eq("isUGCAcceleratorMember", true),
          )
          .collect();
        for (const creator of ugcAcceleratorCreators) {
          creatorIds.add(creator._id);
        }
      }
      // Handle Creator Partner tag
      if (args.tags.includes("Creator Partner")) {
        const creatorPartnerCreators = await ctx.db
          .query("creators")
          .withIndex("by_isCreatorPartner", (q) =>
            q.eq("isCreatorPartner", true),
          )
          .collect();
        for (const creator of creatorPartnerCreators) {
          creatorIds.add(creator._id);
        }
      }
      // Handle CiR tag
      if (args.tags.includes("CiR")) {
        const ciRCreators = await ctx.db
          .query("creators")
          .withIndex("by_isCiR", (q) => q.eq("isCiR", true))
          .collect();
        for (const creator of ciRCreators) {
          creatorIds.add(creator._id);
        }
      }
    }

    return await ctx.runQuery(api.analytics.getCreatorsLeaderboard, {
      creatorIds: Array.from(creatorIds),
      limit: args.limit,
      dateRange: args.dateRange,
    });
  },
});

export const getTagsTopVideos = query({
  args: {
    tags: v.array(v.string()),
    limit: v.optional(v.number()),
    dateRange: v.optional(
      v.object({
        startDate: v.number(),
        endDate: v.number(),
      }),
    ),
  },
  handler: async (
    ctx,
    args,
  ): Promise<{
    videos: Array<{
      rank: number;
      videoId: Id<"contractVideos">;
      title: string;
      url: string;
      views: number;
      platform: string;
      creator: {
        creatorId: Id<"creators">;
        name: string;
        avatarUrl: string | undefined;
        followers: number;
      };
      medianMultiplier: number;
    }>;
    medianViews: number;
    totalVideos: number;
  }> => {
    const creatorIds = new Set<Id<"creators">>();

    // If empty tags array, get all creators (for "All" option)
    if (args.tags.length === 0) {
      const allCreators = await ctx.db.query("creators").collect();
      for (const creator of allCreators) {
        creatorIds.add(creator._id);
      }
    } else {
      if (args.tags.includes("UGC Accelerator")) {
        const ugcAcceleratorCreators = await ctx.db
          .query("creators")
          .withIndex("by_isUGCAcceleratorMember", (q) =>
            q.eq("isUGCAcceleratorMember", true),
          )
          .collect();
        for (const creator of ugcAcceleratorCreators) {
          creatorIds.add(creator._id);
        }
      }
      // Handle Creator Partner tag
      if (args.tags.includes("Creator Partner")) {
        const creatorPartnerCreators = await ctx.db
          .query("creators")
          .withIndex("by_isCreatorPartner", (q) =>
            q.eq("isCreatorPartner", true),
          )
          .collect();
        for (const creator of creatorPartnerCreators) {
          creatorIds.add(creator._id);
        }
      }
      // Handle CiR tag
      if (args.tags.includes("CiR")) {
        const ciRCreators = await ctx.db
          .query("creators")
          .withIndex("by_isCiR", (q) => q.eq("isCiR", true))
          .collect();
        for (const creator of ciRCreators) {
          creatorIds.add(creator._id);
        }
      }
    }

    return await ctx.runQuery(api.analytics.getCreatorsTopVideos, {
      creatorIds: Array.from(creatorIds),
      limit: args.limit,
      dateRange: args.dateRange,
    });
  },
});
