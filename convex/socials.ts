"use node";

import { ConvexError, v } from "convex/values";
import { action, internalAction } from "./_generated/server";

import { ApifyClient } from "apify-client";
import { getAuthUserId } from "@convex-dev/auth/server";
import { internal } from "./_generated/api";

// Helper function to check if a YouTube video is a short by testing URL redirects

async function isYouTubeShort(videoId: string): Promise<boolean> {
  try {
    // Make a HEAD request to the shorts URL to check for redirects
    const shortsUrl = `https://www.youtube.com/shorts/${videoId}`;
    const response = await fetch(shortsUrl, {
      method: "HEAD",
      redirect: "manual", // Don't follow redirects automatically
    });

    // If status is 200, it's a valid shorts URL (no redirect)
    // If status is 3xx, it redirects (not a short)
    return response.status === 200;
  } catch (error) {
    console.error("Error checking YouTube shorts status:", error);
    // Fallback to assuming it's not a short if we can't determine
    return false;
  }
}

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

    await ctx.runMutation(internal.creators.updateCreatorAuthTokens, {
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
    const creator = await ctx.runQuery(
      internal.creators.getCreatorInternalByUserId,
      {
        userId: args.userId,
      },
    );
    if (!creator) {
      throw new Error("Creator not found");
    }

    const creatorAuthTokens = await ctx.runQuery(
      internal.creators.getCreatorAuthTokens,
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
      await ctx.runMutation(internal.creators.updateCreatorAuthTokens, {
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
    const creator = await ctx.runQuery(
      internal.creators.getCreatorInternalByUserId,
      {
        userId: args.userId,
      },
    );
    if (!creator) {
      throw new Error("Creator not found");
    }

    const creatorAuthTokens = await ctx.runQuery(
      internal.creators.getCreatorAuthTokens,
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
      formData.append("client_key", process.env.AUTH_TIKTOK_ID as string);
      formData.append(
        "client_secret",
        process.env.AUTH_TIKTOK_SECRET as string,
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
      await ctx.runMutation(internal.creators.updateCreatorAuthTokens, {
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
    const creator = await ctx.runQuery(
      internal.creators.getCreatorInternalByUserId,
      {
        userId: args.userId,
      },
    );
    if (!creator) {
      throw new Error("Creator not found");
    }

    const creatorAuthTokens = await ctx.runQuery(
      internal.creators.getCreatorAuthTokens,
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
      await ctx.runMutation(internal.creators.updateCreatorAuthTokens, {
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
      internal.creators.getCreatorAuthTokens,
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
          let mediaId = null;
          let foundMedia = null;
          let after = null;
          let hasMore = true;

          // Paginate through all media until we find the one we're looking for
          while (hasMore && !mediaId) {
            const url = new URL(`https://graph.instagram.com/me/media`);
            url.searchParams.set(
              "fields",
              "id,caption,media_type,timestamp,permalink,shortcode",
            );
            url.searchParams.set("access_token", account.accessToken);
            url.searchParams.set("limit", "50");

            if (after) {
              url.searchParams.set("after", after);
            }

            const allMediaResponse = await fetch(url.toString());

            if (!allMediaResponse.ok) {
              throw new Error(
                `Instagram API Error: ${allMediaResponse.statusText}`,
              );
            }

            const allMedia = await allMediaResponse.json();
            console.log(
              `Fetched ${allMedia.data?.length || 0} Instagram posts`,
            );

            // Look for the media with the matching shortcode in this batch
            const matchingMedia = allMedia.data?.find(
              (media: { shortcode: string }) => media.shortcode === shortcode,
            );

            if (matchingMedia) {
              mediaId = matchingMedia.id;
              foundMedia = matchingMedia;
              console.log("Found mediaId:", mediaId);
              break;
            }

            // Check if there's more data to fetch
            hasMore = allMedia.paging?.next ? true : false;
            after = allMedia.paging?.cursors?.after || null;

            // Add a small delay to avoid rate limiting
            if (hasMore) {
              await new Promise((resolve) => setTimeout(resolve, 500));
            }
          }

          if (!mediaId || !foundMedia) {
            throw new Error(
              "Could not extract media ID from Instagram URL - media not found in any batch",
            );
          }

          const response = await fetch(
            `https://graph.instagram.com/v22.0/${mediaId}/insights?metric=comments,likes,saved,shares,views&period=lifetime&access_token=${account.accessToken}`,
          );
          const data = await response.json();
          console.log(data);

          return {
            title: foundMedia.caption,
            postDate: new Date(foundMedia.timestamp).getTime(),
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
        `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics,contentDetails&id=${mediaId}&key=${process.env.YOUTUBE_API_KEY}`,
      );

      if (!response.ok) {
        const errorData = await response.json();
        console.error(`YouTube API Error:`, errorData);
        throw new ConvexError("YouTube API Error");
      }

      const data = await response.json();
      console.log(data);

      const video = data.items?.[0];

      // Check if video already exists in database - if so, skip ownership check
      const existingVideo = await ctx.runQuery(
        internal.videos.getCreatorVideoInternal,
        {
          url: args.url,
          creatorId: args.creatorId,
        },
      );

      // Only run ownership check if video doesn't exist yet
      if (!existingVideo) {
        const videoChannelId = video.snippet?.channelId;

        if (!videoChannelId) {
          throw new ConvexError("Could not determine video channel");
        }

        let isOwned = false;
        for (const account of creatorAuthTokens.youtube || []) {
          // Resolve the handle to channelId using YouTube API
          try {
            const handleResponse = await fetch(
              `https://www.googleapis.com/youtube/v3/channels?part=id&forHandle=${account.handle.replace(/^@/, "")}&key=${process.env.YOUTUBE_API_KEY}`,
            );

            if (handleResponse.ok) {
              const handleData = await handleResponse.json();
              const accountChannelId = handleData.items?.[0]?.id;

              if (accountChannelId === videoChannelId) {
                isOwned = true;
                break;
              }
            }
          } catch (error) {
            console.error(
              `Error resolving handle ${account.handle} to channelId:`,
              error,
            );
            // Continue to next account if this one fails
            continue;
          }
        }

        if (!isOwned) {
          throw new ConvexError("Video is not owned by the creator");
        }
      }
      if (data.items?.[0]) {
        // Check if the video is a YouTube Short by testing the shorts URL
        const isShort = await isYouTubeShort(mediaId);

        return {
          title: video.snippet?.title || "No Title",
          postDate: new Date(video.snippet?.publishedAt).getTime(),
          platform: isShort ? "youtube-shorts" : "youtube",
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
    const creator = await ctx.runQuery(
      internal.creators.getCreatorInternalByUserId,
      {
        userId: args.userId,
      },
    );

    if (!creator) {
      throw new ConvexError("Creator not found");
    }

    const creatorAuthTokens = await ctx.runQuery(
      internal.creators.getCreatorAuthTokens,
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

export const getDownloadUrl = action({
  args: {
    contractVideoId: v.optional(v.id("contractVideos")),
    url: v.string(),
  },
  async handler(ctx, args) {
    const APIFY_API_KEY = process.env.APIFY_API_KEY;
    if (!APIFY_API_KEY) {
      throw new ConvexError("APIFY_API_KEY is not set");
    }

    const client = new ApifyClient({
      token: APIFY_API_KEY,
    });

    // Prepare Actor input
    const input = {
      url: args.url,
      ...(args.url.includes("instagram") || args.url.includes("tiktok")
        ? { mergeAV: true }
        : { mergeYoutube: { quality: 720 } }),
      proxySettings: {
        useApifyProxy: true,
        apifyProxyGroups: ["RESIDENTIAL"],
        apifyProxyCountry: "CA",
      },
    };

    // Run the Actor and wait for it to finish
    const run = await client.actor("hVlkT1FrZB15YsUDo").call(input);

    // Fetch and print Actor results from the run's dataset (if any)
    const { items } = await client.dataset(run.defaultDatasetId).listItems();
    const item = items[0];
    console.log("Item", item);

    type DownloadFormat = { url: string };
    type VideoFormat = DownloadFormat & { resolution: string };

    const downloadUrl = item.download
      ? (item.download as DownloadFormat[])[0]?.url
      : (item.formats as VideoFormat[]).find((format) =>
          format.resolution.includes("540"),
        )?.url ||
        (item.formats as DownloadFormat[])[
          (item.formats as DownloadFormat[]).length - 1
        ]?.url;

    if (!downloadUrl) {
      throw new ConvexError(`No download url found for video: ${args.url}`);
    }

    if (args.contractVideoId) {
      await ctx.runMutation(internal.videos.updateVideoDownloadUrl, {
        contractVideoId: args.contractVideoId,
        downloadUrl,
      });
    }

    return downloadUrl;
  },
});

// will call this function everyday
export const autoTrackSocials = internalAction({
  args: {
    userId: v.id("users"),
  },
  async handler(ctx, args) {
    const creator = await ctx.runQuery(
      internal.creators.getCreatorInternalByUserId,
      {
        userId: args.userId,
      },
    );

    if (!creator) {
      throw new ConvexError("Creator not found");
    }

    const creatorAuthTokens = await ctx.runQuery(
      internal.creators.getCreatorAuthTokens,
      {
        creatorId: creator._id,
      },
    );

    if (!creatorAuthTokens) {
      throw new ConvexError("Creator auth tokens not found");
    }

    for (const platform of ["instagram", "tiktok", "youtube"] as const) {
      const platformAuthTokens = creatorAuthTokens?.[platform];
      if (!platformAuthTokens || !platformAuthTokens.length) {
        continue;
      }

      for (const account of platformAuthTokens) {
        if (account.trackAutomatically) {
          for (const contractId of account.trackAutomatically) {
            // check if the contract is active and/or the end date is in the future
            const contract = await ctx.runQuery(
              internal.partnerships.getPartnershipInternal,
              {
                contractId: contractId,
              },
            );
            if (!contract) {
              throw new ConvexError("Contract not found");
            }
            if (contract.status !== "active") {
              await ctx.runMutation(
                internal.videos.stopTrackingVideosInternal,
                {
                  contractId: contractId,
                  platform: platform,
                  handle: account.handle,
                },
              );
              continue;
            } else {
              let videos: { id: string; url: string }[] = [];
              if (platform === "instagram") {
                // retrieve all videos posted by the user since the contract start date
                videos = await ctx.runAction(
                  internal.socials.getAllInstagramPosts,
                  {
                    accessToken: account.accessToken,
                    startDate: contract.startDate,
                  },
                );
              } else if (platform === "tiktok") {
                videos = await ctx.runAction(
                  internal.socials.getAllTiktokPosts,
                  {
                    accessToken: account.accessToken,
                    startDate: contract.startDate,
                  },
                );

                videos = videos.map((video: { id: string }) => ({
                  id: video.id,
                  url: `https://www.tiktok.com/@${account.handle}/video/${video.id}`,
                }));
              } else if (platform === "youtube") {
                videos = await ctx.runAction(
                  internal.socials.getAllYoutubePosts,
                  {
                    accessToken: account.accessToken,
                    startDate: contract.startDate,
                  },
                );
              }

              for (const video of videos) {
                // check if the video is already part of the contract
                // if the video is not part of the contract, create a new contract video
                // if the video is part of the contract, skip it
                try {
                  await ctx.runAction(
                    internal.videos.addPartnershipVideoInternal,
                    {
                      contractId: contractId,
                      url: video.url,
                    },
                  );
                } catch (error) {
                  console.error("Error adding partnership video:", error);
                  continue;
                }
              }
            }
          }
        }
      }
    }
  },
});

export const getAllInstagramPosts = internalAction({
  args: {
    accessToken: v.string(),
    startDate: v.optional(v.number()),
  },
  async handler(_, args) {
    const allVideos = [];
    let after = null;
    let hasMore = true;

    while (hasMore) {
      const url = new URL(`https://graph.instagram.com/me/media`);
      url.searchParams.set(
        "fields",
        "id,caption,media_type,timestamp,permalink,shortcode",
      );
      url.searchParams.set("access_token", args.accessToken);
      url.searchParams.set("limit", "25"); // Instagram's default/max per page

      if (after) {
        url.searchParams.set("after", after);
      }

      const allMediaResponse = await fetch(url.toString());

      if (!allMediaResponse.ok) {
        const errorText = await allMediaResponse.text();
        console.error("Instagram API Error:", errorText);
        throw new Error(
          `Failed to fetch Instagram posts: ${allMediaResponse.statusText}`,
        );
      }

      const allMedia = await allMediaResponse.json();
      console.log("allMedia", allMedia);
      console.log(`Fetched ${allMedia.data?.length || 0} Instagram posts`);

      if (allMedia.data && allMedia.data.length > 0) {
        allVideos.push(...allMedia.data);
      }

      // Check if there's more data to fetch
      hasMore = allMedia.paging?.next ? true : false;
      after = allMedia.paging?.cursors?.after || null;

      // Add a small delay to avoid rate limiting
      if (hasMore) {
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
    }

    console.log("Filtering videos with startDate:", args.startDate);
    console.log("Total videos before filtering:", allVideos.length);
    const videos = args.startDate
      ? allVideos.filter((video) => {
          const videoTime = new Date(video.timestamp).getTime();
          console.log(
            "Video timestamp:",
            videoTime,
            "Start date:",
            args.startDate,
          );
          return videoTime > (args.startDate as number);
        })
      : allVideos;
    console.log("Total videos after filtering:", videos.length);

    console.log(`Processed ${videos.length} Instagram posts`);
    return videos.map((video) => ({
      id: video.id,
      url: `https://www.instagram.com/p/${video.shortcode}`,
    }));
  },
});

export const getAllTiktokPosts = internalAction({
  args: {
    accessToken: v.string(),
    startDate: v.optional(v.number()),
  },
  async handler(_, args) {
    let allVideos = [];
    let cursor = null;
    let hasMore = true;

    while (hasMore) {
      const response: Response = await fetch(
        "https://open.tiktokapis.com/v2/video/list/?fields=id,create_time,video_description,cover_image_url,title",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${args.accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            max_count: 20,
            ...(cursor && { cursor }),
          }),
        },
      );

      if (!response.ok) {
        const errorData = await response.json();
        console.error("TikTok API Error:", errorData);
        throw new Error(
          `TikTok API Error: ${errorData.error?.message || "Unknown error"}`,
        );
      }

      const responseData = await response.json();

      if (responseData.data?.videos) {
        const videosWithIds = responseData.data.videos.map(
          (video: { id: string; create_time: number }) => ({
            id: video.id,
            create_time: video.create_time,
          }),
        );
        allVideos.push(...videosWithIds);
      }

      hasMore = responseData.data?.has_more || false;
      cursor = responseData.data?.cursor || null;

      // Add a small delay to avoid rate limiting
      if (hasMore) {
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
    }

    // Filter by startDate if provided
    if (args.startDate) {
      allVideos = allVideos.filter((video: { create_time: number }) => {
        return video.create_time * 1000 >= (args.startDate as number); // Convert TikTok timestamp to milliseconds
      });
    }

    console.log(`Processed ${allVideos.length} TikTok videos`);
    return allVideos;
  },
});

export const getAllYoutubePosts = internalAction({
  args: {
    accessToken: v.string(),
    startDate: v.optional(v.number()), // Unix timestamp in milliseconds
  },
  async handler(_, args) {
    // First, get the user's channel and uploads playlist ID
    const channelResponse = await fetch(
      "https://www.googleapis.com/youtube/v3/channels?part=contentDetails&mine=true",
      {
        headers: {
          Authorization: `Bearer ${args.accessToken}`,
          Accept: "application/json",
        },
      },
    );

    if (!channelResponse.ok) {
      throw new Error(
        `YouTube API error getting channel: ${channelResponse.status} ${channelResponse.statusText}`,
      );
    }

    const channelData = await channelResponse.json();
    console.log("channelData", channelData);
    const uploadsPlaylistId =
      channelData.items?.[0]?.contentDetails?.relatedPlaylists?.uploads;
    console.log("uploadsPlaylistId", uploadsPlaylistId);
    if (!uploadsPlaylistId) {
      throw new Error(
        "Could not get uploads playlist ID for the authenticated user",
      );
    }

    let allVideos: {
      snippet: { resourceId: { videoId: string }; publishedAt: string };
    }[] = [];
    let nextPageToken = "";

    do {
      const url = new URL(
        "https://www.googleapis.com/youtube/v3/playlistItems",
      );
      url.searchParams.set("part", "snippet");
      url.searchParams.set("playlistId", uploadsPlaylistId);
      url.searchParams.set("maxResults", "50");
      if (nextPageToken) {
        url.searchParams.set("pageToken", nextPageToken);
      }

      const response = await fetch(url.toString(), {
        headers: {
          Authorization: `Bearer ${args.accessToken}`,
          Accept: "application/json",
        },
      });

      if (!response.ok) {
        throw new Error(
          `YouTube API error: ${response.status} ${response.statusText}`,
        );
      }

      const data = await response.json();

      if (data.items) {
        allVideos = allVideos.concat(data.items);
      }

      console.log(`Fetched ${data.items?.length || 0} YouTube videos`);
      nextPageToken = data.nextPageToken || "";
    } while (nextPageToken);

    // Filter by startDate if provided
    if (args.startDate) {
      allVideos = allVideos.filter((video) => {
        const videoTime = new Date(video.snippet.publishedAt).getTime();
        return videoTime >= (args.startDate as number);
      });
    }

    console.log("allVideos", allVideos);
    console.log(`Processed ${allVideos.length} YouTube videos`);

    return allVideos.map((video) => ({
      id: video.snippet.resourceId.videoId,
      url: `https://www.youtube.com/watch?v=${video.snippet.resourceId.videoId}`,
    }));
  },
});

type TTProfileVideo = {
  id: string;
  text: string;
  textLanguage: string;
  createTime: number;
  createTimeISO: string;
  isAd: boolean;
  authorMeta: {
    id: string;
    name: string;
    profileUrl: string;
    nickName: string;
    verified: boolean;
    signature: string;
    bioLink: string | null;
    originalAvatarUrl: string;
    avatar: string;
    commerceUserInfo: {
      commerceUser: boolean;
    };
    privateAccount: boolean;
    region: string;
    roomId: string;
    ttSeller: boolean;
    following: number;
    friends: number;
    fans: number;
    heart: number;
    video: number;
    digg: number;
  };
  musicMeta: {
    musicName: string;
    musicAuthor: string;
    musicOriginal: boolean;
    playUrl: string;
    coverMediumUrl: string;
    originalCoverMediumUrl: string;
    musicId: string;
  };
  webVideoUrl: string;
  mediaUrls: string[];
  videoMeta: {
    height: number;
    width: number;
    duration: number;
    coverUrl: string;
    originalCoverUrl: string;
    definition: string;
    format: string;
  };
  diggCount: number;
  shareCount: number;
  playCount: number;
  collectCount: number;
  commentCount: number;
  mentions: string[];
  detailedMentions: unknown[];
  hashtags: Array<{
    name: string;
  }>;
  effectStickers: unknown[];
  isSlideshow: boolean;
  isPinned: boolean;
  isSponsored: boolean;
  input: string;
  fromProfileSection: string;
};

export const retrieveTTProfileVideos = action({
  args: {
    handle: v.string(),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    console.log("UserId is making the request", userId);

    const APIFY_API_KEY = process.env.APIFY_API_KEY;
    if (!APIFY_API_KEY) {
      throw new ConvexError("APIFY_API_KEY is not set");
    }

    const client = new ApifyClient({
      token: APIFY_API_KEY,
    });

    const input = {
      profiles: [args.handle],
      resultsPerPage: 5,
      profileScrapeSections: ["videos"],
      profileSorting: "latest",
      excludePinnedPosts: false,
      shouldDownloadCovers: false,
      shouldDownloadSlideshowImages: false,
      shouldDownloadSubtitles: false,
      shouldDownloadVideos: true,
    };

    const run = await client.actor("OtzYfK1ndEGdwWFKQ").call(input);
    const { items } = await client.dataset(run.defaultDatasetId).listItems();

    // Return the video items
    return items.map((item) => item as TTProfileVideo);
  },
});

export const retrieveTTProfileVideosInternal = internalAction({
  args: {
    handle: v.string(),
  },
  handler: async (_, args) => {
    const APIFY_API_KEY = process.env.APIFY_API_KEY;
    if (!APIFY_API_KEY) {
      throw new ConvexError("APIFY_API_KEY is not set");
    }

    const client = new ApifyClient({
      token: APIFY_API_KEY,
    });

    const input = {
      profiles: [args.handle],
      resultsPerPage: 10, // Get more videos for better analytics
      profileScrapeSections: ["videos"],
      profileSorting: "latest",
      excludePinnedPosts: false,
      shouldDownloadCovers: false,
      shouldDownloadSlideshowImages: false,
      shouldDownloadSubtitles: false,
      shouldDownloadVideos: true,
    };

    const run = await client.actor("OtzYfK1ndEGdwWFKQ").call(input);
    const { items } = await client.dataset(run.defaultDatasetId).listItems();

    // Return the video items
    return items.map((item) => item as TTProfileVideo);
  },
});

type InstagramProfileVideo = {
  id: string;
  type: string;
  shortCode: string;
  caption: string;
  hashtags: string[];
  mentions: string[];
  url: string;
  commentsCount: number;
  firstComment: string;
  latestComments: {
    id: string;
    text: string;
    ownerUsername: string;
    ownerProfilePicUrl: string;
    timestamp: string;
    repliesCount: number;
    replies: unknown[];
    likesCount: number;
    owner: {
      id: string;
      is_verified: boolean;
      profile_pic_url: string;
      username: string;
    };
  }[];
  dimensionsHeight: number;
  dimensionsWidth: number;
  displayUrl: string;
  images: string[];
  alt: string;
  likesCount: number;
  timestamp: string;
  childPosts: unknown[];
  ownerFullName: string;
  ownerUsername: string;
  ownerId: string;
  isCommentsDisabled: boolean;
  inputUrl: string;
  isSponsored: boolean;
  videoPlayCount: number;
};

// Helper function to convert channel ID to uploads playlist ID
// Channel ID format: UCxxxxxxxxxxxxxxxxxxxxxx
// Uploads playlist ID: UUxxxxxxxxxxxxxxxxxxxxxx (replace UC with UU)
const getUploadsPlaylistId = (channelId: string): string => {
  return channelId.replace(/^UC/, "UU");
};

export const retrieveYTProfileVideos = internalAction({
  args: {
    handle: v.string(),
  },
  handler: async (_, args) => {
    // 1. Get creator profile and channel ID
    const response = await fetch(
      `https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&forHandle=${args.handle}&key=${process.env.YOUTUBE_API_KEY}`,
    );

    if (!response.ok) {
      throw new ConvexError(
        `Failed to fetch creator profile: ${response.text()}`,
      );
    }
    console.log("Response", response);

    console.log("Response", response);
    console.log("handle", args.handle);

    const data = await response.json();
    console.log("Data", data);
    const channel = data.items?.[0];
    console.log("Channel", channel);

    if (!channel) {
      throw new ConvexError("Creator profile not found");
    }

    // 2. Get creator videos using PlaylistItems API (100x cheaper than Search API)
    const uploadsPlaylistId = getUploadsPlaylistId(channel.id);
    const videoIdsResponse = await fetch(
      `https://www.googleapis.com/youtube/v3/playlistItems?key=${process.env.YOUTUBE_API_KEY}&playlistId=${uploadsPlaylistId}&part=snippet&maxResults=10&order=date`,
    );

    if (!videoIdsResponse.ok) {
      const errorText = await videoIdsResponse.text();
      throw new ConvexError(`Failed to fetch creator videos: ${errorText}`);
    }

    const videoIdsData = await videoIdsResponse.json();

    console.log(
      "Video IDs",
      videoIdsData.items.map(
        (item: { snippet: { resourceId: { videoId: string } } }) =>
          item.snippet.resourceId.videoId,
      ),
    );

    // 3. Get detailed video information
    const videoIds = videoIdsData.items.map(
      (item: { snippet: { resourceId: { videoId: string } } }) =>
        item.snippet.resourceId.videoId,
    );

    const videosResponse = await fetch(
      `https://www.googleapis.com/youtube/v3/videos?key=${process.env.YOUTUBE_API_KEY}&id=${videoIds.join(",")}&part=snippet,statistics,contentDetails`,
    );

    if (!videosResponse.ok) {
      throw new ConvexError("Failed to fetch creator videos");
    }

    const videosData = await videosResponse.json();

    // Format the response to match the structure of other profile video functions
    const formattedVideos = videosData.items.map(
      (video: {
        id: string;
        snippet: {
          title: string;
          description: string;
          publishedAt: string;
          thumbnails: unknown;
        };
        statistics: {
          viewCount?: string;
          likeCount?: string;
          commentCount?: string;
        };
        contentDetails: {
          duration: string;
        };
      }) => ({
        id: video.id,
        title: video.snippet.title,
        description: video.snippet.description,
        publishedAt: video.snippet.publishedAt,
        thumbnails: video.snippet.thumbnails,
        statistics: {
          viewCount: parseInt(video.statistics.viewCount || "0"),
          likeCount: parseInt(video.statistics.likeCount || "0"),
          commentCount: parseInt(video.statistics.commentCount || "0"),
        },
        duration: video.contentDetails.duration,
        url: `https://www.youtube.com/watch?v=${video.id}`,
      }),
    );

    console.log(`Processed ${formattedVideos.length} YouTube videos`);
    return formattedVideos;
  },
});

export const retrieveInstagramProfileVideos = internalAction({
  args: {
    handle: v.string(),
  },
  handler: async (_, args) => {
    const APIFY_API_KEY = process.env.APIFY_API_KEY;
    if (!APIFY_API_KEY) {
      throw new ConvexError("APIFY_API_KEY is not set");
    }

    const client = new ApifyClient({
      token: APIFY_API_KEY,
    });

    const input = {
      addParentData: false,
      directUrls: [`https://www.instagram.com/${args.handle}/`],
      enhanceUserSearchWithFacebookPage: false,
      isUserReelFeedURL: false,
      isUserTaggedFeedURL: false,
      resultsLimit: 1,
      resultsType: "stories",
      searchLimit: 1,
      searchType: "hashtag",
    };

    const run = await client.actor("shu8hvrXbJbY3Eb9W").call(input);
    const { items } = await client.dataset(run.defaultDatasetId).listItems();

    // Return the video items
    return items.map((item) => item as InstagramProfileVideo);
  },
});

// Public action: retrieve Instagram profile videos by handle (for competitors UI)
export const retrieveInstagramProfileVideosAction = action({
  args: {
    handle: v.string(),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    const APIFY_API_KEY = process.env.APIFY_API_KEY;
    if (!APIFY_API_KEY) {
      throw new ConvexError("APIFY_API_KEY is not set");
    }

    const client = new ApifyClient({
      token: APIFY_API_KEY,
    });

    const input = {
      addParentData: false,
      directUrls: [`https://www.instagram.com/${args.handle}/`],
      enhanceUserSearchWithFacebookPage: false,
      isUserReelFeedURL: false,
      isUserTaggedFeedURL: false,
      resultsLimit: 1,
      resultsType: "stories",
      searchLimit: 1,
      searchType: "hashtag",
    };

    const run = await client.actor("shu8hvrXbJbY3Eb9W").call(input);
    const { items } = await client.dataset(run.defaultDatasetId).listItems();

    return items as InstagramProfileVideo[];
  },
});

// Public action: retrieve recent YouTube Shorts by handle
export const retrieveYTShortsProfileVideos = action({
  args: {
    handle: v.string(),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    // Get channel by handle
    const channelRes = await fetch(
      `https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&forHandle=${args.handle}&key=${process.env.YOUTUBE_API_KEY}`,
    );
    if (!channelRes.ok) {
      throw new ConvexError("Failed to fetch YouTube channel by handle");
    }
    const channelData = await channelRes.json();
    const channel = channelData.items?.[0];
    if (!channel) {
      throw new ConvexError("YouTube channel not found for handle");
    }

    // Search for recent short videos from the channel
    const searchUrl = new URL("https://www.googleapis.com/youtube/v3/search");
    searchUrl.searchParams.set("key", process.env.YOUTUBE_API_KEY as string);
    searchUrl.searchParams.set("part", "snippet");
    searchUrl.searchParams.set("channelId", channel.id);
    searchUrl.searchParams.set("maxResults", "10");
    searchUrl.searchParams.set("order", "date");
    searchUrl.searchParams.set("type", "video");
    // Not perfect, but approximates shorts (<4 minutes)
    searchUrl.searchParams.set("videoDuration", "short");

    const searchRes = await fetch(searchUrl.toString());
    if (!searchRes.ok) {
      throw new ConvexError("Failed to search YouTube videos");
    }
    const searchData = await searchRes.json();
    const videoIds: string[] = (searchData.items || []).map(
      (i: { id: { videoId: string } }) => i.id.videoId,
    );

    if (videoIds.length === 0)
      return [] as Array<{
        id: string;
        title: string;
        description: string;
        publishedAt: string;
        statistics: {
          viewCount: number;
          likeCount: number;
          commentCount: number;
        };
        url: string;
      }>;

    const videosRes = await fetch(
      `https://www.googleapis.com/youtube/v3/videos?key=${process.env.YOUTUBE_API_KEY}&id=${videoIds.join(",")}&part=snippet,statistics,contentDetails`,
    );
    if (!videosRes.ok) {
      throw new ConvexError("Failed to fetch YouTube videos");
    }
    const videosData = await videosRes.json();

    return (videosData.items || []).map(
      (video: {
        id: string;
        snippet: { title: string; description: string; publishedAt: string };
        statistics: {
          viewCount?: string;
          likeCount?: string;
          commentCount?: string;
        };
      }) => ({
        id: video.id,
        title: video.snippet.title,
        description: video.snippet.description,
        publishedAt: video.snippet.publishedAt,
        statistics: {
          viewCount: parseInt(video.statistics.viewCount || "0"),
          likeCount: parseInt(video.statistics.likeCount || "0"),
          commentCount: parseInt(video.statistics.commentCount || "0"),
        },
        url: `https://www.youtube.com/watch?v=${video.id}`,
      }),
    );
  },
});

/**
 * Public action to track channel videos to Mixpanel during onboarding
 * Called from the frontend when user provides their channel link
 */
export const trackChannelVideosToMixpanel = action({
  args: {
    channelLink: v.string(),
  },
  async handler(ctx, args) {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    // Get user email from the database
    const user = await ctx.runQuery(internal.app.getCurrentUserInternal, {
      userId,
    });
    if (!user?.email) {
      throw new ConvexError("User email not found");
    }

    // Call the internal action
    await ctx.scheduler.runAfter(
      0,
      internal.socials.trackChannelVideosToMixpanelInternal,
      {
        channelLink: args.channelLink,
        userEmail: user.email,
      },
    );
  },
});

/**
 * Internal action to retrieve videos from a channel link and send view data to Mixpanel
 * Used during onboarding to track creator performance
 */
export const trackChannelVideosToMixpanelInternal = internalAction({
  args: {
    channelLink: v.string(),
    userEmail: v.string(),
  },
  async handler(ctx, args) {
    try {
      // Determine platform from URL
      const platform = args.channelLink.includes("instagram")
        ? "instagram"
        : args.channelLink.includes("tiktok")
          ? "tiktok"
          : args.channelLink.includes("youtube")
            ? "youtube"
            : null;

      if (!platform) {
        console.log("Unsupported platform for channel link:", args.channelLink);
        return;
      }

      let videos: unknown[] = [];
      let channelHandle = "";

      // Extract handle from URL and fetch videos based on platform
      if (platform === "instagram") {
        // Extract Instagram handle from URL
        const match = args.channelLink.match(/instagram\.com\/([^/?]+)/);
        if (!match) {
          console.log("Could not extract Instagram handle from URL");
          return;
        }
        channelHandle = match[1];

        try {
          videos = await ctx.runAction(
            internal.socials.retrieveInstagramProfileVideos,
            {
              handle: channelHandle,
            },
          );
        } catch (error) {
          console.error("Error fetching Instagram videos:", error);
          return;
        }
      } else if (platform === "tiktok") {
        // Extract TikTok handle from URL
        const match = args.channelLink.match(/tiktok\.com\/@([^/?]+)/);
        if (!match) {
          console.log("Could not extract TikTok handle from URL");
          return;
        }
        channelHandle = match[1];

        try {
          videos = await ctx.runAction(
            internal.socials.retrieveTTProfileVideosInternal,
            {
              handle: channelHandle,
            },
          );
        } catch (error) {
          console.error("Error fetching TikTok videos:", error);
          return;
        }
      } else if (platform === "youtube") {
        // Extract YouTube handle from URL
        const match = args.channelLink.match(/youtube\.com\/@([^/?]+)/);
        if (!match) {
          console.log("Could not extract YouTube handle from URL");
          return;
        }
        channelHandle = match[1];

        try {
          videos = await ctx.runAction(
            internal.socials.retrieveYTProfileVideos,
            {
              handle: channelHandle,
            },
          );
        } catch (error) {
          console.error("Error fetching YouTube videos:", error);
          return;
        }
      }

      // Limit to last 10 videos and extract view counts
      const last10Videos = videos.slice(0, 10);
      const videoViews = last10Videos.map((video, index) => {
        if (platform === "instagram") {
          const instagramVideo = video as InstagramProfileVideo;
          return {
            videoIndex: index + 1,
            views: instagramVideo.videoPlayCount || 0,
            title: instagramVideo.caption?.substring(0, 50) || "No title",
            url: instagramVideo.url || "",
          };
        } else if (platform === "tiktok") {
          const tiktokVideo = video as TTProfileVideo;
          return {
            videoIndex: index + 1,
            views: tiktokVideo.playCount || 0,
            title: tiktokVideo.text?.substring(0, 50) || "No title",
            url: tiktokVideo.webVideoUrl || "",
          };
        } else if (platform === "youtube") {
          const youtubeVideo = video as {
            statistics?: { viewCount?: number };
            title?: string;
            url?: string;
          };
          return {
            videoIndex: index + 1,
            views: youtubeVideo.statistics?.viewCount || 0,
            title: youtubeVideo.title?.substring(0, 50) || "No title",
            url: youtubeVideo.url || "",
          };
        }
        return {
          videoIndex: index + 1,
          views: 0,
          title: "Unknown",
          url: "",
        };
      });

      // Calculate aggregate stats
      const totalViews = videoViews.reduce(
        (sum, video) => sum + video.views,
        0,
      );
      const averageViews =
        videoViews.length > 0 ? Math.round(totalViews / videoViews.length) : 0;
      const maxViews = Math.max(...videoViews.map((v) => v.views), 0);

      // Send to Mixpanel
      await ctx.runAction(internal.mixpanel.trackEvent, {
        eventName: "Onboarding Channel Videos Retrieved",
        userEmail: args.userEmail,
        properties: {
          platform: platform,
          channel_handle: channelHandle,
          channel_link: args.channelLink,
          total_videos_retrieved: videoViews.length,
          total_views: totalViews,
          average_views: averageViews,
          max_views: maxViews,
          retrieval_timestamp: new Date().toISOString(),
          has_more_than_100k_views_3_times:
            videoViews.filter((v) => v.views >= 100000).length >= 3,
          has_more_than_10k_views_3_times:
            videoViews.filter((v) => v.views >= 10000).length >= 3,
          has_more_than_1k_views_3_times:
            videoViews.filter((v) => v.views >= 1000).length >= 3,
        },
      });

      console.log(
        `Successfully tracked ${videoViews.length} videos for ${platform} channel ${channelHandle}`,
      );
    } catch (error) {
      console.error("Error in trackChannelVideosToMixpanel:", error);
      // Don't throw - we don't want this to break the onboarding flow
    }
  },
});

/**
 * Internal action to process a single batch of users with channel links
 * This processes users in batches to avoid timeouts
 */
export const processBatchOfUsersChannelVideos = internalAction({
  args: {
    cursor: v.union(v.string(), v.null()),
    numItems: v.number(),
    totalProcessedCount: v.optional(v.number()), // Track total processed count across all batches
  },
  async handler(ctx, args) {
    try {
      // Get a batch of users
      const batchResult = await ctx.runQuery(
        internal.app.getUsersWithChannelLinksBatch,
        {
          cursor: args.cursor,
          numItems: args.numItems,
        },
      );

      const { users, continueCursor, isDone } = batchResult;

      if (users.length === 0) {
        console.log("No users found in this batch");
        return { processed: 0 };
      }

      console.log(
        `Processing batch of ${users.length} users with channel links`,
      );

      let currentTotalProcessed = args.totalProcessedCount || 0;

      // Process each user in this batch
      for (const user of users) {
        try {
          if (!user.email || !user.mainVideoChannelLink) {
            console.log(
              `Skipping user ${user._id}: missing email or channel link`,
            );
            continue;
          }

          if (user.mainVideoChannelLink.includes("youtube")) {
            console.log(
              "Skipping users with youtube channel links, it's already been tracked.",
            );
            continue;
          }

          // Calculate delay based on total processed count across all batches
          const delayMs = currentTotalProcessed * 30000; // 30 seconds per user

          // Schedule the tracking action for this user
          await ctx.scheduler.runAfter(
            delayMs,
            internal.socials.trackChannelVideosToMixpanelInternal,
            {
              channelLink: user.mainVideoChannelLink,
              userEmail: user.email,
            },
          );

          currentTotalProcessed++;
          console.log(
            `Scheduled tracking with main video channel link ${user.mainVideoChannelLink} for user ${user.email} (delay: ${delayMs}ms)`,
          );
        } catch (error) {
          console.error(
            `Error scheduling tracking for user ${user._id}:`,
            error,
          );
        }
      }

      // Schedule next batch recursively if not done
      if (!isDone) {
        await ctx.scheduler.runAfter(
          0,
          internal.socials.processBatchOfUsersChannelVideos,
          {
            cursor: continueCursor,
            numItems: args.numItems,
            totalProcessedCount: currentTotalProcessed,
          },
        );
      }

      console.log(`Processed ${currentTotalProcessed} users in this batch`);

      return { processed: currentTotalProcessed };
    } catch (error) {
      console.error("Error in processBatchOfUsersChannelVideos:", error);
      throw error;
    }
  },
});
