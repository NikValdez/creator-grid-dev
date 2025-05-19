import { ConvexError, v } from "convex/values";

import { getAuthUserId } from "@convex-dev/auth/server";
import { query } from "./_generated/server";

export const isAppCreatorOrAppFounder = query({
  args: {
    creatorId: v.id("creators"),
    appId: v.id("apps"),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);

    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    const creator = await ctx.db.get(args.creatorId);

    if (!creator) {
      throw new ConvexError("Creator not found");
    }

    const creatorPartnerships = await ctx.db
      .query("appCreators")
      .withIndex("by_creator", (q) => q.eq("creatorId", args.creatorId))
      .collect();

    const creatorApplications = await ctx.db
      .query("creatorApplications")
      .withIndex("by_creator", (q) => q.eq("creatorId", args.creatorId))
      .collect();

    const hasRelationshipWithApp =
      creatorPartnerships.some(
        (partnership) => partnership.appId === args.appId,
      ) ||
      creatorApplications.some(
        (application) => application.appId === args.appId,
      );

    const isCreator = userId === creator.userId && hasRelationshipWithApp;

    const appFounders = await ctx.db
      .query("appFounders")
      .withIndex("by_app", (q) => q.eq("appId", args.appId))
      .collect();

    const isAppFounder = appFounders.some(
      (founder) => founder.userId === userId,
    );

    return isCreator
      ? creator._id
      : isAppFounder
        ? appFounders.find((founder) => founder.userId === userId)?.userId
        : false;
  },
});
