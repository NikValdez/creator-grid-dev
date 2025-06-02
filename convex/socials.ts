import { ConvexError, v } from "convex/values";
import { api, internal } from "./_generated/api";
import {
  internalAction,
  internalMutation,
  internalQuery,
  mutation,
} from "./_generated/server";

import { getAuthUserId } from "@convex-dev/auth/server";

export const saveInstagramAccessToken = internalAction({
  args: {
    handle: v.string(),
    shortLivedAccessToken: v.string(),
    creatorId: v.id("creators"),
  },
  async handler(ctx, args) {
    console.log(
      "Swapping Instagram short Lived access token for Long Lived access token...",
    );

    const url = new URL("https://graph.instagram.com/access_token");
    url.searchParams.append("grant_type", "ig_exchange_token");
    url.searchParams.append(
      "client_secret",
      process.env.AUTH_INSTAGRAM_SECRET as string,
    );
    url.searchParams.append("access_token", args.shortLivedAccessToken);

    const response = await fetch(url.toString(), {
      method: "GET",
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error("Instagram API Error:", errorText);
      throw new Error(`Failed to exchange token: ${response.statusText}`);
    }

    const data = await response.json();
    console.log("Response data:", data);

    if (!data.access_token) {
      throw new Error("No access token in response");
    }

    console.log("New Long Lived Token received");

    await ctx.runMutation(internal.socials.updateCreatorAuthTokens, {
      creatorId: args.creatorId,
      platform: "instagram",
      handle: args.handle,
      accessToken: data.access_token,
    });
  },
});

// ---- Will call these functions periodically through a cronjob ---- //
export const refreshInstagramAccessToken = internalAction({
  args: {
    userId: v.id("users"),
  },
  async handler(ctx, args) {
    const creator = await ctx.runQuery(internal.creators.getCreatorInternal, {
      userId: args.userId,
    });
    if (!creator) {
      throw new Error("Creator not found");
    }

    const creatorAuthTokens = await ctx.runQuery(
      internal.socials.getCreatorAuthTokens,
      {
        creatorId: creator._id,
      },
    );

    if (!creatorAuthTokens || !creatorAuthTokens.instagram?.length) {
      throw new Error("No Instagram tokens found");
    }

    // Refresh tokens for all Instagram accounts
    for (const instagramAccount of creatorAuthTokens.instagram || []) {
      const url = new URL("https://graph.instagram.com/refresh_access_token");
      url.searchParams.append("grant_type", "ig_refresh_token");
      url.searchParams.append("access_token", instagramAccount.accessToken);

      const response = await fetch(url.toString(), {
        method: "GET",
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error(
          `Instagram API Error for handle ${instagramAccount.handle}:`,
          errorText,
        );
        continue; // Skip to next account if this one fails
      }

      const data = await response.json();
      console.log(`Response data for ${instagramAccount.handle}:`, data);

      if (!data.access_token) {
        console.error(
          `No access token in response for ${instagramAccount.handle}`,
        );
        continue;
      }

      // Update tokens for this account
      await ctx.runMutation(internal.socials.updateCreatorAuthTokens, {
        creatorId: creator._id,
        platform: "instagram",
        handle: instagramAccount.handle,
        accessToken: data.access_token,
      });
    }
  },
});

export const refreshTiktokAccessToken = internalAction({
  args: {
    userId: v.id("users"),
  },
  async handler(ctx, args) {
    const creator = await ctx.runQuery(internal.creators.getCreatorInternal, {
      userId: args.userId,
    });
    if (!creator) {
      throw new Error("Creator not found");
    }

    const creatorAuthTokens = await ctx.runQuery(
      internal.socials.getCreatorAuthTokens,
      {
        creatorId: creator._id,
      },
    );

    if (!creatorAuthTokens || !creatorAuthTokens.tiktok?.length) {
      throw new Error("No TikTok tokens found");
    }

    // Refresh tokens for all TikTok accounts
    for (const tiktokAccount of creatorAuthTokens.tiktok || []) {
      const formData = new URLSearchParams();
      formData.append(
        "client_key",
        process.env.AUTH_TIKTOK_CLIENT_KEY as string,
      );
      formData.append(
        "client_secret",
        process.env.AUTH_TIKTOK_CLIENT_SECRET as string,
      );
      formData.append("grant_type", "refresh_token");
      formData.append("refresh_token", tiktokAccount.refreshToken);

      const response = await fetch(
        "https://open.tiktokapis.com/v2/oauth/token/",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
            "Cache-Control": "no-cache",
          },
          body: formData,
        },
      );

      if (!response.ok) {
        const errorData = await response.json();
        console.error(
          `TikTok API Error for handle ${tiktokAccount.handle}:`,
          errorData,
        );
        continue; // Skip to next account if this one fails
      }

      const data = await response.json();
      console.log(`Response data for ${tiktokAccount.handle}:`, data);

      if (!data.access_token || !data.refresh_token) {
        console.error(`Missing tokens in response for ${tiktokAccount.handle}`);
        continue;
      }

      // Update tokens for this account
      await ctx.runMutation(internal.socials.updateCreatorAuthTokens, {
        creatorId: creator._id,
        platform: "tiktok",
        handle: tiktokAccount.handle,
        accessToken: data.access_token,
        refreshToken: data.refresh_token,
      });
    }
  },
});

export const refreshYouTubeAccessToken = internalAction({
  args: {
    userId: v.id("users"),
  },
  async handler(ctx, args) {
    const creator = await ctx.runQuery(internal.creators.getCreatorInternal, {
      userId: args.userId,
    });
    if (!creator) {
      throw new Error("Creator not found");
    }

    const creatorAuthTokens = await ctx.runQuery(
      internal.socials.getCreatorAuthTokens,
      {
        creatorId: creator._id,
      },
    );

    if (!creatorAuthTokens || !creatorAuthTokens.youtube?.length) {
      throw new Error("No YouTube tokens found");
    }

    // Refresh tokens for all YouTube accounts
    for (const youtubeAccount of creatorAuthTokens.youtube || []) {
      const url = new URL("https://oauth2.googleapis.com/token");
      url.searchParams.append(
        "client_id",
        process.env.AUTH_GOOGLE_ID as string,
      );
      url.searchParams.append(
        "client_secret",
        process.env.AUTH_GOOGLE_SECRET as string,
      );
      url.searchParams.append("grant_type", "refresh_token");
      url.searchParams.append("refresh_token", youtubeAccount.refreshToken);

      const response = await fetch(url.toString(), {
        method: "POST",
      });

      if (!response.ok) {
        const errorData = await response.json();
        console.error(
          `YouTube API Error for handle ${youtubeAccount.handle}:`,
          errorData,
        );
        continue; // Skip to next account if this one fails
      }

      const data = await response.json();
      console.log(`Response data for ${youtubeAccount.handle}:`, data);

      if (!data.access_token) {
        console.error(
          `No access token in response for ${youtubeAccount.handle}`,
        );
        continue;
      }

      // Update tokens for this account
      await ctx.runMutation(internal.socials.updateCreatorAuthTokens, {
        creatorId: creator._id,
        platform: "youtube",
        handle: youtubeAccount.handle,
        accessToken: data.access_token,
        refreshToken: data.refresh_token || youtubeAccount.refreshToken,
      });
    }
  },
});

export type VideoStats = {
  title: string;
  postDate: number;
  platform: string;
  views: number;
  likes: number;
  shares?: number;
  bookmarks?: number;
  comments: number;
};

export const getVideoStats = internalAction({
  args: {
    url: v.string(),
    creatorId: v.id("creators"),
  },
  async handler(ctx, args): Promise<VideoStats | null | undefined> {
    const platform = args.url.includes("instagram")
      ? "instagram"
      : args.url.includes("tiktok")
        ? "tiktok"
        : args.url.includes("youtube")
          ? "youtube"
          : null;

    if (!platform) {
      throw new Error("URL is not supported");
    }

    const creatorAuthTokens = await ctx.runQuery(
      internal.socials.getCreatorAuthTokens,
      {
        creatorId: args.creatorId,
      },
    );

    if (!creatorAuthTokens) {
      throw new Error("No creator auth tokens found");
    }

    if (platform === "instagram") {
      const urlParts = args.url.split("/");
      console.log(urlParts);
      const shortcode = urlParts[4];
      console.log(shortcode);

      for (const account of creatorAuthTokens.instagram || []) {
        try {
          const allMediaResponse = await fetch(
            `https://graph.instagram.com/me/media?fields=id,caption,media_type,timestamp,permalink,shortcode&access_token=${account.accessToken}`,
          );

          const allMedia = await allMediaResponse.json();
          console.log(allMedia);

          const mediaId = allMedia.data.find(
            (media: { shortcode: string }) => media.shortcode === shortcode,
          )?.id;
          console.log(mediaId);

          if (!mediaId) {
            throw new Error("Could not extract media ID from Instagram URL");
          }

          const response = await fetch(
            `https://graph.instagram.com/v22.0/${mediaId}/insights?metric=comments,likes,saved,shares,views&period=lifetime&access_token=${account.accessToken}`,
          );
          const data = await response.json();
          console.log(data);

          return {
            title: allMedia.data.find(
              (media: { shortcode: string }) => media.shortcode === shortcode,
            )?.caption,
            postDate: new Date(
              allMedia.data.find(
                (media: { shortcode: string }) => media.shortcode === shortcode,
              )?.timestamp,
            ).getTime(),
            platform: "instagram",
            comments: data.data.find(
              (metric: { name: string }) => metric.name === "comments",
            )?.values[0]?.value,
            likes: data.data.find(
              (metric: { name: string }) => metric.name === "likes",
            )?.values[0]?.value,
            bookmarks: data.data.find(
              (metric: { name: string }) => metric.name === "saved",
            )?.values[0]?.value,
            shares: data.data.find(
              (metric: { name: string }) => metric.name === "shares",
            )?.values[0]?.value,
            views: data.data.find(
              (metric: { name: string }) => metric.name === "views",
            )?.values[0]?.value,
          };
        } catch (error) {
          console.error(
            `Error fetching data for ${account.handle}. Will try next account if exists`,
          );
          console.error(error);
        }
      }
      return null;
    } else if (platform === "tiktok") {
      // Handle different TikTok URL formats
      let mediaId;
      const url = new URL(args.url);

      if (url.hostname === "vm.tiktok.com") {
        // Short URL format - need to follow redirect
        const response = await fetch(args.url);
        const fullUrl = response.url;
        const match = fullUrl.match(/video\/(\d+)/);
        if (match) {
          mediaId = match[1];
        }
      } else {
        // Full URL format
        const match = args.url.match(/video\/(\d+)/);
        if (match) {
          mediaId = match[1];
        }
      }

      if (!mediaId) {
        throw new Error("Could not extract video ID from TikTok URL");
      }

      for (const account of creatorAuthTokens.tiktok || []) {
        try {
          const response = await fetch(
            "https://open.tiktokapis.com/v2/video/query/?fields=id,create_time,video_description,like_count,comment_count,share_count,view_count",
            {
              method: "POST",
              headers: {
                Authorization: `Bearer ${account.accessToken}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                filters: {
                  video_ids: [mediaId],
                },
              }),
            },
          );

          if (!response.ok) {
            const errorData = await response.json();
            console.error(`TikTok API Error for ${account.handle}:`, errorData);
            // If this is the last account in the array, throw error
            if (
              account ===
              creatorAuthTokens.tiktok?.[creatorAuthTokens.tiktok?.length - 1]
            ) {
              throw new ConvexError(
                `${errorData.error?.message || "Unknown error"}`,
              );
            }
            continue;
          }

          const data = await response.json();
          console.log(data);

          if (data.data?.videos?.[0]) {
            const video = data.data.videos[0];
            return {
              title: video.video_description || "No Title",
              postDate: video.create_time * 1000, // Convert to milliseconds
              platform: "tiktok",
              comments: video.comment_count,
              likes: video.like_count,
              views: video.view_count,
              shares: video.share_count,
            };
          }
        } catch (error) {
          console.error(`Error fetching data for ${account.handle}:`, error);
          continue;
        }
      }

      return null;
    } else if (platform === "youtube") {
      // Extract video ID from YouTube URL
      let mediaId;
      const urlObj = new URL(args.url);

      if (urlObj.hostname === "youtu.be") {
        // Short URL format
        mediaId = urlObj.pathname.slice(1);
      } else if (urlObj.pathname.includes("/shorts/")) {
        // YouTube Shorts URL format
        mediaId = urlObj.pathname.split("/shorts/")[1].split("?")[0];
      } else {
        // Regular youtube.com URL
        mediaId = urlObj.searchParams.get("v");
      }

      if (!mediaId) {
        throw new Error("Could not extract video ID from YouTube URL");
      }

      const response = await fetch(
        `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics&id=${mediaId}&key=${process.env.YOUTUBE_API_KEY}`,
      );

      if (!response.ok) {
        const errorData = await response.json();
        console.error(`YouTube API Error:`, errorData);
        throw new ConvexError("YouTube API Error");
      }

      const data = await response.json();
      console.log(data);

      const video = data.items?.[0];
      let isOwned = false;
      for (const account of creatorAuthTokens.youtube || []) {
        if (video.snippet?.channelTitle === account.handle) {
          isOwned = true;
          break;
        }
      }
      if (!isOwned) {
        throw new ConvexError("Video is not owned by the creator");
      }
      if (data.items?.[0]) {
        return {
          title: video.snippet?.title || "No Title",
          postDate: new Date(video.snippet?.publishedAt).getTime(),
          platform: "youtube",
          comments: parseInt(video.statistics?.commentCount),
          likes: parseInt(video.statistics?.likeCount),
          views: parseInt(video.statistics?.viewCount),
        };
      }
      return null;
    }
  },
});

export const updateCreatorStats = internalAction({
  args: {
    userId: v.id("users"),
  },
  async handler(ctx, args) {
    const creator = await ctx.runQuery(internal.creators.getCreatorInternal, {
      userId: args.userId,
    });

    if (!creator) {
      throw new ConvexError("Creator not found");
    }

    const creatorAuthTokens = await ctx.runQuery(
      internal.socials.getCreatorAuthTokens,
      {
        creatorId: creator._id,
      },
    );
    for (const platform of ["instagram", "tiktok", "youtube"] as const) {
      const platformAuthTokens = creatorAuthTokens?.[platform];
      if (!platformAuthTokens || !platformAuthTokens.length) {
        continue;
      }

      for (const account of platformAuthTokens) {
        console.log("Account", account);
        try {
          if (platform === "instagram") {
            const response = await fetch(
              `https://graph.instagram.com/me?fields=followers_count,media_count&access_token=${account.accessToken}`,
            );
            const data = await response.json();
            console.log(`INSTAGRAM: ${account.handle}`, data);
            if (data.followers_count) {
              console.log(
                `INSTAGRAM: ${account.handle} has ${data.followers_count} followers and ${data.media_count} posts`,
              );
              await ctx.runMutation(internal.creators.updateCreatorInternal, {
                creatorAuthId: creatorAuthTokens._id,
                platform: "instagram",
                handle: account.handle,
                followerCount: data.followers_count,
                postCount: data.media_count,
              });
            }
          } else if (platform === "tiktok") {
            const response = await fetch(
              `https://open.tiktokapis.com/v2/user/info/?fields=follower_count,video_count`,
              {
                method: "GET",
                headers: {
                  Authorization: `Bearer ${account.accessToken}`,
                },
              },
            );
            const data = await response.json();
            console.log(`TIKTOK: ${account.handle}`, data);
            if (data.data?.user?.follower_count) {
              console.log(
                `TIKTOK: ${account.handle} has ${data.data.user.follower_count} followers and ${data.data.user.video_count} videos`,
              );
              await ctx.runMutation(internal.creators.updateCreatorInternal, {
                creatorAuthId: creatorAuthTokens._id,
                platform: "tiktok",
                handle: account.handle,
                followerCount: data.data.user.follower_count,
                postCount: data.data.user.video_count,
              });
            }
          } else if (platform === "youtube") {
            const response = await fetch(
              `https://www.googleapis.com/youtube/v3/channels?part=statistics&mine=true`,
              {
                headers: {
                  Authorization: `Bearer ${account.accessToken}`,
                  Accept: "application/json",
                },
              },
            );
            const data = await response.json();
            console.log(`YOUTUBE: ${account.handle}`, data);
            if (data.items?.[0]?.statistics) {
              const stats = data.items[0].statistics;
              console.log(
                `YOUTUBE: ${account.handle} has ${stats.subscriberCount} subscribers and ${stats.videoCount} videos`,
              );
              await ctx.runMutation(internal.creators.updateCreatorInternal, {
                creatorAuthId: creatorAuthTokens._id,
                platform: "youtube",
                handle: account.handle,
                followerCount: parseInt(stats.subscriberCount),
                postCount: parseInt(stats.videoCount),
              });
            }
          }
        } catch (error) {
          console.error(
            `Error updating stats for ${platform} account ${account.handle}:`,
            error,
          );
          continue;
        }
      }
    }
  },
});

export const updateVisbilityOrRemoveSocialAccount = mutation({
  args: {
    creatorId: v.id("creators"),
    handle: v.string(),
    platform: v.union(
      v.literal("instagram"),
      v.literal("tiktok"),
      v.literal("youtube"),
    ),
    isPublic: v.boolean(),
    remove: v.boolean(),
  },
  async handler(ctx, args) {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("User not found");
    }

    const creator = await ctx.runQuery(api.creators.getCreatorByCreatorId, {
      creatorId: args.creatorId,
    });

    if (!creator) {
      throw new ConvexError("Creator not found");
    }

    if (creator.userId !== userId) {
      throw new ConvexError(
        "You are not authorized to remove this social account",
      );
    }

    const creatorAuthTokens = await ctx.runQuery(
      internal.socials.getCreatorAuthTokens,
      {
        creatorId: args.creatorId,
      },
    );

    if (!creatorAuthTokens) {
      throw new ConvexError("No creator auth tokens found");
    }

    const socialAccount = creatorAuthTokens?.[args.platform]?.find(
      (token) => token.handle === args.handle,
    );

    if (!socialAccount) {
      throw new ConvexError("Social account not found");
    }

    if (args.remove) {
      const newSocialAccounts = creatorAuthTokens[args.platform]?.filter(
        (token) => token.handle !== args.handle,
      );

      await ctx.db.patch(creatorAuthTokens._id, {
        [args.platform]: newSocialAccounts,
      });
    } else {
      const newSocialAccounts = creatorAuthTokens[args.platform]?.map(
        (account) =>
          account.handle === args.handle
            ? { ...account, isPublic: args.isPublic }
            : account,
      );

      await ctx.db.patch(creatorAuthTokens._id, {
        [args.platform]: newSocialAccounts,
      });
    }
  },
});

// ---- Helper functions ---- //
export const getCreatorAuthTokens = internalQuery({
  args: {
    creatorId: v.id("creators"),
  },
  async handler(ctx, args) {
    return await ctx.db
      .query("creatorAuthTokens")
      .withIndex("by_creator", (q) => q.eq("creatorId", args.creatorId))
      .first();
  },
});

export const updateCreatorAuthTokens = internalMutation({
  args: {
    creatorId: v.id("creators"),
    platform: v.union(
      v.literal("instagram"),
      v.literal("tiktok"),
      v.literal("youtube"),
    ),
    handle: v.string(),
    accessToken: v.string(),
    refreshToken: v.optional(v.string()), // instagram doesn't have a refresh token
  },
  handler: async (ctx, args) => {
    const creatorAuthTokens = await ctx.db
      .query("creatorAuthTokens")
      .withIndex("by_creator", (q) => q.eq("creatorId", args.creatorId))
      .first();

    if (!creatorAuthTokens) {
      await ctx.db.insert("creatorAuthTokens", {
        creatorId: args.creatorId,
        [args.platform]: [
          {
            handle: args.handle,
            accessToken: args.accessToken,
            refreshToken: args.refreshToken,
            isPublic: true,
          },
        ],
      });
      return;
    }

    const socialAccount = creatorAuthTokens?.[args.platform]?.find(
      (token) => token.handle === args.handle,
    );
    if (!socialAccount) {
      await ctx.db.patch(creatorAuthTokens._id, {
        [args.platform]: [
          ...(creatorAuthTokens[args.platform] || []),
          args.platform === "instagram"
            ? {
                handle: args.handle,
                accessToken: args.accessToken,
                isPublic: true,
              }
            : {
                handle: args.handle,
                accessToken: args.accessToken,
                refreshToken: args.refreshToken,
                isPublic: true,
              },
        ],
      });
    } else {
      await ctx.db.patch(creatorAuthTokens._id, {
        [args.platform]: (creatorAuthTokens[args.platform] || []).map(
          (token) =>
            token.handle === args.handle
              ? args.platform === "instagram"
                ? {
                    handle: args.handle,
                    accessToken: args.accessToken,
                  }
                : {
                    handle: args.handle,
                    accessToken: args.accessToken,
                    refreshToken: args.refreshToken,
                  }
              : token,
        ),
      });
    }
  },
});
