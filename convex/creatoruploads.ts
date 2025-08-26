import { ConvexError, v } from "convex/values";
import { action, mutation, query } from "./_generated/server";

import { getAuthUserId } from "@convex-dev/auth/server";

// Query to get all uploaded videos for a creator
export const getCreatorUploadedVideos = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Not authenticated");
    }

    // Get the creator to verify ownership
    const creator = await ctx.db
      .query("creators")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();

    if (!creator) {
      throw new ConvexError("Creator not found");
    }

    // Get all uploaded videos for this creator
    const uploadedVideos = await ctx.db
      .query("creatorUploadedVideos")
      .withIndex("by_creator", (q) => q.eq("creatorId", creator._id))
      .collect();

    // retrieve urls for all uploaded videos
    const uploadedVideosWithUrls = await Promise.all(
      uploadedVideos.map(async (video) => {
        const url = await ctx.storage.getUrl(video.videoStorageId);
        return {
          ...video,
          url,
        };
      }),
    );

    return uploadedVideosWithUrls;
  },
});

// Mutation to upload a new video for a creator
export const uploadCreatorVideo = mutation({
  args: {
    videoStorageId: v.id("_storage"),
    type: v.union(v.literal("hook"), v.literal("productdemo")),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Not authenticated");
    }

    // Get the creator to verify ownership
    const creator = await ctx.db
      .query("creators")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();

    if (!creator) {
      throw new ConvexError("Creator not found");
    }

    // Create the uploaded video record
    const uploadedVideoId = await ctx.db.insert("creatorUploadedVideos", {
      creatorId: creator._id,
      videoStorageId: args.videoStorageId,
      type: args.type,
    });

    return uploadedVideoId;
  },
});

// Query to get uploaded videos by type for a creator
export const getCreatorUploadedVideosByType = query({
  args: {
    type: v.union(v.literal("hook"), v.literal("productdemo")),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Not authenticated");
    }

    // Get the creator to verify ownership
    const creator = await ctx.db
      .query("creators")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();

    if (!creator) {
      throw new ConvexError("Creator not found");
    }

    // Get uploaded videos of specific type for this creator
    const uploadedVideos = await ctx.db
      .query("creatorUploadedVideos")
      .withIndex("by_creator_and_type", (q) =>
        q.eq("creatorId", creator._id).eq("type", args.type),
      )
      .collect();

    // retrieve urls for all uploaded videos
    const uploadedVideosWithUrls = await Promise.all(
      uploadedVideos.map(async (video) => {
        const url = await ctx.storage.getUrl(video.videoStorageId);
        return {
          ...video,
          url,
        };
      }),
    );

    return uploadedVideosWithUrls;
  },
});

// Mutation to delete an uploaded video
export const deleteCreatorVideo = mutation({
  args: {
    videoId: v.id("creatorUploadedVideos"),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Not authenticated");
    }

    // Get the uploaded video
    const uploadedVideo = await ctx.db.get(args.videoId);
    if (!uploadedVideo) {
      throw new ConvexError("Video not found");
    }

    // Get the creator to verify ownership
    const creator = await ctx.db
      .query("creators")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();

    if (!creator) {
      throw new ConvexError("Creator not found");
    }

    if (uploadedVideo.creatorId !== creator._id) {
      throw new ConvexError("Unauthorized access to creator video");
    }

    // Delete the uploaded video record
    await ctx.db.delete(args.videoId);

    // delete it from storage
    await ctx.storage.delete(uploadedVideo.videoStorageId);

    return { success: true };
  },
});

// Query to get product demos for an app
export const getAppProductDemos = query({
  args: {
    appId: v.id("apps"),
  },
  handler: async (ctx, args) => {
    // Get the app
    const app = await ctx.db.get(args.appId);
    if (!app) {
      throw new ConvexError("App not found");
    }

    // If no product demos, return empty array
    if (!app.productDemos || app.productDemos.length === 0) {
      return [];
    }

    // Get URLs for all product demos
    const demosWithUrls = await Promise.all(
      app.productDemos.map(async (demoStorageId, index) => {
        const url = await ctx.storage.getUrl(demoStorageId);
        return {
          _id: demoStorageId,
          title: `Product Demo ${index + 1}`,
          url,
        };
      }),
    );

    return demosWithUrls;
  },
});

// Action to render video using external service
export const renderVideo = action({
  args: {
    inputProps: v.object({
      hookVideo: v.optional(v.string()),
      productDemo: v.optional(v.string()),
      durationInFrames: v.number(),
      overlayText: v.optional(v.string()),
      textPosition: v.optional(
        v.union(v.literal("top"), v.literal("center"), v.literal("bottom")),
      ),
      hookDuration: v.optional(v.number()),
      productDemoDuration: v.optional(v.number()),
    }),
  },
  handler: async (_ctx, args) => {
    try {
      const response = await fetch(
        "https://remotion-backend-tut2.onrender.com/render",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            // "ngrok-skip-browser-warning": "true",
          },
          body: JSON.stringify({
            inputProps: args.inputProps,
          }),
        },
      );

      if (!response.ok) {
        throw new Error(
          `Render service error: ${response.status} ${response.statusText}`,
        );
      }

      const contentType = response.headers.get("content-type");

      if (contentType?.includes("video/")) {
        throw new Error(
          "Server is still returning video file instead of download URL. Please check your server implementation.",
        );
      }

      const result = await response.json();

      if (!result.success) {
        throw new Error("Render failed on server");
      }

      return {
        success: true,
        downloadUrl: result.downloadUrl,
        renderId: result.renderId,
        filename: result.filename,
        fileSize: result.fileSize,
        contentType: result.contentType,
      };
    } catch (error) {
      throw new ConvexError(
        `Failed to render video: ${error instanceof Error ? error.message : "Unknown error"}`,
      );
    }
  },
});
