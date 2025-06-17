import { ConvexError, v } from "convex/values";

import { action } from "./_generated/server";

// Types based on the TopYappers API response
interface RawTopYappersVideo {
  iv_id: string;
  user_id: string;
  user_handle: string;
  video_id: string;
  source: "tiktok" | "instagram" | "youtube";
  comments: number;
  description: string;
  hashtags: string[];
  likes: number;
  shares: number;
  subtitles: null | string;
  user_followers: number;
  views: number;
  date_created_timestamp: number;
}

export interface TopYappersVideo {
  id: string;
  userHandle: string;
  userFollowers: number;
  views: number;
  likes: number;
  comments: number;
  shares: number;
  hashtags: string[];
  description: string;
  url: string;
  thumbnailUrl: string;
  createdAt: string;
  platform: "tiktok" | "instagram" | "youtube";
}

interface PaginationResponse {
  page: number;
  perPage: number;
  total: number;
  totalPages: number;
}

interface TopYappersResponse {
  data: TopYappersVideo[];
  pagination: PaginationResponse;
}

// Query parameters interface based on the API documentation
export interface TopYappersQueryParams {
  userHandle?: string;
  userFollowersMin?: number;
  userFollowersMax?: number;
  viewsMin?: number;
  viewsMax?: number;
  likesMin?: number;
  likesMax?: number;
  commentsMin?: number;
  commentsMax?: number;
  sharesMin?: number;
  sharesMax?: number;
  hashtags?: string;
  textSearch?: string;
  sortOrder?: "asc" | "desc";
  sortBy?: "user_followers" | "views" | "shares" | "likes";
  page?: number;
  perPage?: number;
}

export const getVideos = action({
  args: {
    // Define all possible query parameters
    userHandle: v.optional(v.string()),
    userFollowersMin: v.optional(v.number()),
    userFollowersMax: v.optional(v.number()),
    viewsMin: v.optional(v.number()),
    viewsMax: v.optional(v.number()),
    likesMin: v.optional(v.number()),
    likesMax: v.optional(v.number()),
    commentsMin: v.optional(v.number()),
    commentsMax: v.optional(v.number()),
    sharesMin: v.optional(v.number()),
    sharesMax: v.optional(v.number()),
    hashtags: v.optional(v.string()),
    textSearch: v.optional(v.string()),
    sortOrder: v.optional(v.union(v.literal("asc"), v.literal("desc"))),
    sortBy: v.optional(
      v.union(
        v.literal("user_followers"),
        v.literal("views"),
        v.literal("shares"),
        v.literal("likes"),
      ),
    ),
    page: v.optional(v.number()),
    perPage: v.optional(v.number()),
  },
  handler: async (ctx, args): Promise<TopYappersResponse> => {
    // Get the API key from environment variables
    const apiKey = process.env.TOPYAPPERS_API_KEY;
    if (!apiKey) {
      throw new ConvexError("TopYappers API key is not configured");
    }

    // Construct query parameters
    const queryParams = new URLSearchParams();
    Object.entries(args).forEach(([key, value]) => {
      if (value !== undefined) {
        queryParams.append(key, value.toString());
      }
    });

    console.log(queryParams.toString());

    try {
      const response = await fetch(
        `https://www.topyappers.com/api/v1/videos?${queryParams.toString()}`,
        {
          method: "GET",
          headers: {
            "x-ty-api-key": apiKey,
          },
        },
      );

      if (!response.ok) {
        if (response.status === 429) {
          throw new ConvexError("Rate limit exceeded for TopYappers API");
        }
        const errorText = await response.text();
        throw new ConvexError(
          `TopYappers API error: ${response.status} - ${errorText}`,
        );
      }

      const data = await response.json();

      console.log(data);

      // Transform the API response to match our expected format
      if (data.response && Array.isArray(data.response.data)) {
        return {
          data: data.response.data.map((video: RawTopYappersVideo) => {
            // Generate platform-specific URL
            let videoUrl = "";
            switch (video.source) {
              case "tiktok":
                videoUrl = `https://www.tiktok.com/@${video.user_handle}/video/${video.video_id}`;
                break;
              case "instagram":
                videoUrl = `https://www.instagram.com/p/${video.video_id}/`;
                break;
              case "youtube":
                videoUrl = `https://www.youtube.com/watch?v=${video.video_id}`;
                break;
              default:
                videoUrl = ""; // Fallback for unknown platforms
            }

            return {
              id: video.iv_id,
              userHandle: video.user_handle,
              userFollowers: video.user_followers,
              views: video.views,
              likes: video.likes,
              comments: video.comments,
              shares: video.shares,
              hashtags: video.hashtags || [],
              description: video.description,
              url: videoUrl,
              thumbnailUrl: "", // API doesn't provide thumbnail URL
              createdAt: new Date(
                video.date_created_timestamp * 1000,
              ).toISOString(),
              platform: video.source,
            };
          }),
          pagination: {
            page: data.response.page,
            perPage: 10,
            total: data.response.total_pages * 10,
            totalPages: data.response.total_pages,
          },
        };
      }

      // If response format is unexpected, return empty response
      return {
        data: [],
        pagination: {
          page: 0,
          perPage: 0,
          total: 0,
          totalPages: 0,
        },
      };
    } catch (error) {
      console.error("Error fetching videos from TopYappers:", error);
      throw new ConvexError(
        error instanceof Error
          ? error.message
          : "Failed to fetch videos from TopYappers",
      );
    }
  },
});
