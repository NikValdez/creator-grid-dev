import { ConvexError } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";
import { paginationOptsValidator } from "convex/server";
import { query } from "./_generated/server";

export const getPaginatedCreatorVideos = query({
  args: {
    paginationOpts: paginationOptsValidator,
  },
  handler: async (ctx, args) => {
    const user = await getAuthUserId(ctx);

    if (!user) {
      throw new ConvexError("Unauthorized");
    }

    const creator = await ctx.db
      .query("creators")
      .withIndex("by_user", (q) => q.eq("userId", user))
      .first();

    if (!creator) {
      throw new ConvexError("Creator not found");
    }

    const videos = await ctx.db
      .query("contractVideos")
      .withIndex("by_creator", (q) => q.eq("creatorId", creator._id))
      .paginate(args.paginationOpts);

    return videos;
  },
});

export const getCreatorApps = query({
  args: {},
  handler: async (ctx, args) => {
    const user = await getAuthUserId(ctx);

    if (!user) {
      throw new ConvexError("Unauthorized");
    }

    const creator = await ctx.db
      .query("creators")
      .withIndex("by_user", (q) => q.eq("userId", user))
      .first();

    if (!creator) {
      throw new ConvexError("Creator not found");
    }

    const creatorApps = await ctx.db
      .query("appCreators")
      .withIndex("by_creator", (q) => q.eq("creatorId", creator._id))
      .collect();

    const appDetails = await Promise.all(
      creatorApps.map(async (app) => {
        return await ctx.db.get(app.appId);
      }),
    );

    const formattedApps = appDetails
      .filter((app): app is NonNullable<typeof app> => app !== null)
      .map((app) => ({
        id: app._id,
        name: app.name,
        description: app.description,
        website: app.website,
        iosAppStoreLink: app.iosAppStoreLink,
        androidAppStoreLink: app.androidAppStoreLink,
        status: app.status,
      }));

    return formattedApps;
  },
});
