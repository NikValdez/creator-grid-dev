import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";

import { api } from "./_generated/api";
import { paginationOptsValidator } from "convex/server";

export const getChatMessages = query({
  args: {
    creatorId: v.id("creators"),
    appId: v.id("apps"),
    paginationOpts: paginationOptsValidator,
  },
  handler: async (ctx, args) => {
    const isAuthorized = await ctx.runQuery(
      api.helpers.isAppCreatorOrAppFounder,
      {
        creatorId: args.creatorId,
        appId: args.appId,
      },
    );

    if (!isAuthorized) {
      throw new ConvexError("Unauthorized");
    }

    const messages = await ctx.db
      .query("chatMessages")
      .withIndex("by_creator_and_app", (q) =>
        q.eq("creatorId", args.creatorId).eq("appId", args.appId),
      )
      .paginate(args.paginationOpts);

    return messages;
  },
});

export const sendMessage = mutation({
  args: {
    creatorId: v.id("creators"),
    appId: v.id("apps"),
    message: v.string(),
  },
  handler: async (ctx, args) => {
    const founderOrCreatorId = await ctx.runQuery(
      api.helpers.isAppCreatorOrAppFounder,
      {
        creatorId: args.creatorId,
        appId: args.appId,
      },
    );

    if (!founderOrCreatorId) {
      throw new ConvexError("Unauthorized");
    }

    await ctx.db.insert("chatMessages", {
      creatorId: args.creatorId,
      appId: args.appId,
      senderId: founderOrCreatorId,
      message: args.message,
    });
  },
});
