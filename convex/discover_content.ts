import { action } from "./_generated/server";
import { v } from "convex/values";

interface TikTokContent {
  duration: number;
  video_url: string;
  create_time: number;
  is_sponsored: boolean;
  id: string;
  engagement_rate: number;
  is_tiktok_shop: boolean;
  views: number;
  likes: number;
  desc: string;
}

interface TikTokCreator {
  video_count: number;
  total_likes: number;
  follower_count: number;
  instagram_id: string;
  nickname: string;
  bio: string;
  username: string;
  youtube_channel_id: string;
  instagram_exist: boolean;
  youtube_exist: boolean;
  email: string;
  profile_picture: string;
  country: string;
  average_engagement_rate: number;
  average_views: number;
  last_posted_at: number;
  contents?: TikTokContent[];
}

interface APIResponse {
  total: number;
  creators: TikTokCreator[];
  error?: {
    message: string;
  };
}

interface SearchRequestBody {
  page?: number;
  max_content_result_to_show?: number;
  follower_count?: string;
  views?: string;
  date_posted?: string;
  countries?: string[];
  caption_keywords?: string[][];
  average_engagement_rate?: string;
}

// Helper functions to convert filter values
function getViewRangeFromMinMax(
  minViews: string,
  maxViews?: string,
): string | undefined {
  if (minViews === "any" && (!maxViews || maxViews === "any")) {
    return undefined;
  }

  const getViewValue = (view: string): number => {
    if (view === "any") return 0;
    const multiplier = view.endsWith("m")
      ? 1000000
      : view.endsWith("k")
        ? 1000
        : 1;
    return parseFloat(view.replace(/[km]/i, "")) * multiplier;
  };

  const minValue = getViewValue(minViews);
  const maxValue =
    maxViews && maxViews !== "any" ? getViewValue(maxViews) : 500000000;

  return `${minValue}-${maxValue}`;
}

function getFollowerRangeFromMinMax(
  minFollowers: string,
  maxFollowers?: string,
): string | undefined {
  if (minFollowers === "any" && (!maxFollowers || maxFollowers === "any")) {
    return undefined;
  }

  const getFollowerValue = (followers: string): number => {
    if (followers === "any") return 0;
    const ranges: { [key: string]: number } = {
      "1k": 1000,
      "10k": 10000,
      "50k": 50000,
      "100k": 100000,
      "500k": 500000,
      "1m": 1000000,
      "5m": 5000000,
      "10m": 10000000,
      "50m": 50000000,
      "100m": 100000000,
    };
    return ranges[followers] || 0;
  };

  const minValue = getFollowerValue(minFollowers);
  const maxValue =
    maxFollowers && maxFollowers !== "any"
      ? getFollowerValue(maxFollowers)
      : 100000000;

  return `${minValue}-${maxValue}`;
}

function getDateTimestamp(datePosted: string): string | undefined {
  const now = Math.floor(Date.now() / 1000); // Convert to seconds
  const ranges: { [key: string]: string } = {
    "3days": `${now - 3 * 24 * 60 * 60}-${now}`,
    "7days": `${now - 7 * 24 * 60 * 60}-${now}`,
    "30days": `${now - 30 * 24 * 60 * 60}-${now}`,
    "3months": `${now - 90 * 24 * 60 * 60}-${now}`,
    "6months": `${now - 180 * 24 * 60 * 60}-${now}`,
  };
  return ranges[datePosted];
}

export const searchVideos = action({
  args: {
    minViews: v.string(),
    maxViews: v.optional(v.string()),
    followersCount: v.string(),
    maxFollowers: v.optional(v.string()),
    datePosted: v.string(),
    keywords: v.string(),
    keywordGroups: v.array(v.array(v.string())),
    countries: v.array(v.string()),
    page: v.optional(v.number()),
  },
  handler: async (_, args) => {
    console.log("Searching for videos", args);
    const API_KEY = process.env.RAPID_AI_API_KEY;
    if (!API_KEY) {
      throw new Error("RapidAPI key not configured");
    }

    // Use new range functions that support min/max
    const viewRange = getViewRangeFromMinMax(args.minViews, args.maxViews);
    const followerRange = getFollowerRangeFromMinMax(
      args.followersCount,
      args.maxFollowers,
    );
    const datePostedRange = getDateTimestamp(args.datePosted);

    // Use keywordGroups for caption search with AND/OR logic
    const captionKeywords =
      args.keywordGroups.length > 0
        ? args.keywordGroups.map((group) =>
            group.map((keyword) => keyword.toLowerCase()),
          )
        : [];

    const requestBody: SearchRequestBody = {
      page: args.page || 1,
    };

    // Only add filters if they have values
    if (followerRange) requestBody.follower_count = followerRange;
    if (viewRange) requestBody.views = viewRange;
    if (datePostedRange) requestBody.date_posted = datePostedRange;
    if (args.countries.length > 0) requestBody.countries = args.countries;
    if (captionKeywords.length > 0)
      requestBody.caption_keywords = captionKeywords;

    requestBody.max_content_result_to_show = 1;

    console.log("Request Body", requestBody);

    try {
      const response = await fetch(
        "https://tiktok-influencer-contact-database.p.rapidapi.com/v1/search",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-rapidapi-host":
              "tiktok-influencer-contact-database.p.rapidapi.com",
            "x-rapidapi-key": API_KEY,
          },
          body: JSON.stringify(requestBody),
        },
      );

      if (!response.ok) {
        const error = await response.json();
        throw new Error(
          error.message || `HTTP error! status: ${response.status}`,
        );
      }

      const data: APIResponse = await response.json();
      console.log("Received Data", data);

      if (data.error) {
        throw new Error(data.error.message || "API returned an error");
      }

      // Return the data directly since it already matches our expected structure
      return {
        creators: data.creators,
        pagination: {
          currentPage: args.page || 1,
          hasMore: data.total > data.creators.length,
          totalResults: data.total,
        },
      };
    } catch (error: unknown) {
      if (error instanceof Error) {
        throw new Error(`Failed to fetch TikTok creators: ${error.message}`);
      }
      throw new Error("Failed to fetch TikTok creators: Unknown error");
    }
  },
});
