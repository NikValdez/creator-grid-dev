import {
  internalAction,
  internalMutation,
  internalQuery,
} from "./_generated/server";

import { internal } from "./_generated/api";
import { v } from "convex/values";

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
              }
            : {
                handle: args.handle,
                accessToken: args.accessToken,
                refreshToken: args.refreshToken,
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
