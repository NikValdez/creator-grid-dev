import { internal } from "./_generated/api";
import { internalAction } from "./_generated/server";
import { v } from "convex/values";

export const saveInstagramAccessToken = internalAction({
  args: {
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

    await ctx.runMutation(internal.creators.updateCreatorProfile, {
      creatorId: args.creatorId,
      instagramAccessToken: data.access_token,
    });
  },
});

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
    const accessToken = creator.instagramAccessToken;
    if (!accessToken) {
      throw new Error("No access token available");
    }

    const url = new URL("https://graph.instagram.com/refresh_access_token");
    url.searchParams.append("grant_type", "ig_refresh_token");
    url.searchParams.append("access_token", accessToken);

    const response = await fetch(url.toString(), {
      method: "GET",
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error("Instagram API Error:", errorText);
      throw new Error(`Failed to refresh token: ${response.statusText}`);
    }

    const data = await response.json();
    console.log("Response data:", data);

    if (!data.access_token) {
      throw new Error("No access token in response");
    }

    console.log("Token refreshed successfully");

    await ctx.runMutation(internal.creators.updateCreatorProfile, {
      creatorId: creator._id,
      instagramAccessToken: data.access_token,
    });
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
    const refreshToken = creator.tiktokRefreshToken;
    if (!refreshToken) {
      throw new Error("No refresh token available");
    }

    const formData = new URLSearchParams();
    formData.append("client_key", process.env.AUTH_TIKTOK_CLIENT_KEY as string);
    formData.append(
      "client_secret",
      process.env.AUTH_TIKTOK_CLIENT_SECRET as string,
    );
    formData.append("grant_type", "refresh_token");
    formData.append("refresh_token", refreshToken);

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
      console.error("TikTok API Error:", errorData);
      throw new Error(
        `Failed to refresh token: ${errorData.error_description || response.statusText}`,
      );
    }

    const data = await response.json();
    console.log("Response data:", data);

    if (!data.access_token || !data.refresh_token) {
      throw new Error("Missing tokens in response");
    }

    console.log("Token refreshed successfully");

    // Store the new tokens
    await ctx.runMutation(internal.creators.updateCreatorProfile, {
      creatorId: creator._id,
      tiktokAccessToken: data.access_token,
      tiktokRefreshToken: data.refresh_token,
    });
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
    const refreshToken = creator.youtubeRefreshToken;
    if (!refreshToken) {
      throw new Error("No refresh token available");
    }

    const url = new URL("https://oauth2.googleapis.com/token");
    url.searchParams.append("client_id", process.env.AUTH_GOOGLE_ID as string);
    url.searchParams.append(
      "client_secret",
      process.env.AUTH_GOOGLE_SECRET as string,
    );
    url.searchParams.append("grant_type", "refresh_token");
    url.searchParams.append("refresh_token", refreshToken);

    const response = await fetch(url.toString(), {
      method: "POST",
    });

    if (!response.ok) {
      const errorData = await response.json();
      console.error("YouTube API Error:", errorData);
      throw new Error(`Failed to refresh token: ${response.statusText}`);
    }

    const data = await response.json();
    console.log("Response data:", data);

    if (!data.access_token) {
      throw new Error("No access token in response");
    }

    await ctx.runMutation(internal.creators.updateCreatorProfile, {
      creatorId: creator._id,
      youtubeAccessToken: data.access_token,
      youtubeRefreshToken: data.refresh_token,
    });
  },
});
