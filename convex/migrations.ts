import { internalMutation, mutation } from "@cvx/_generated/server";

import { ConvexError } from "convex/values";

// export const migrateContractsToCampaigns = internalMutation({
//   args: {},
//   handler: async (ctx) => {
//     const apps = await ctx.db.query("apps").collect();

//     for (const app of apps) {
//       const existingCampaign = await ctx.db
//         .query("campaigns")
//         .withIndex("by_app", (q) => q.eq("appId", app._id))
//         .first();

//       if (existingCampaign) {
//         console.log(`${app.name} already has a campaign, skipping`);
//         continue;
//       }

//       const newCampaign = await ctx.db.insert("campaigns", {
//         name: `${app.name} CiR Campaign`,
//         appId: app._id,
//         status: "active",
//         isPublic: true,
//         type: "CiR",
//         creatorBrief: app.creatorBrief,
//         budgetCpmMin: app.budgetCpmMin,
//         budgetCpmMax: app.budgetCpmMax,
//         budgetFlatFeeMin: app.budgetFlatFeeMin,
//         budgetFlatFeeMax: app.budgetFlatFeeMax,
//       });

//       const chatMessages = await ctx.db
//         .query("chatMessages")
//         .withIndex("by_app", (q) => q.eq("appId", app._id))
//         .collect();

//       for (const chatMessage of chatMessages) {
//         await ctx.db.patch(chatMessage._id, {
//           campaignId: newCampaign,
//         });
//       }

//       const creatorInvites = await ctx.db
//         .query("creatorInvites")
//         .withIndex("by_app", (q) => q.eq("appId", app._id))
//         .collect();

//       for (const creatorInvite of creatorInvites) {
//         await ctx.db.patch(creatorInvite._id, {
//           campaignId: newCampaign,
//         });
//       }

//       const contracts = await ctx.db
//         .query("creatorContracts")
//         .withIndex("by_app", (q) => q.eq("appId", app._id))
//         .collect();

//       for (const contract of contracts) {
//         await ctx.db.patch(contract._id, {
//           campaignId: newCampaign,
//         });
//       }

//       const creatorApplications = await ctx.db
//         .query("creatorApplications")
//         .withIndex("by_app", (q) => q.eq("appId", app._id))
//         .collect();

//       for (const application of creatorApplications) {
//         await ctx.db.patch(application._id, {
//           campaignId: newCampaign,
//         });
//       }
//     }
//   },
// });

export const changeProdEmailsForDevEmails = internalMutation({
  args: {},
  handler: async (ctx) => {
    const users = await ctx.db.query("users").collect();

    for (const user of users) {
      if (user.email) {
        const newEmail = user.email.replace(/@[^@]+$/, "@test.com");
        await ctx.db.patch(user._id, {
          email: newEmail,
        });
      }
    }
  },
});

/**
 * Adds the user with email "creators@creatorgrid.io" as an admin of all apps they're not already admin of.
 * This is done by ensuring that this user has an "admin" appFounders record for every app.
 */
export const makeCreatorsEmailAdminOfAllApps = mutation({
  args: {},
  handler: async (ctx) => {
    // 1. Locate the userId for creators@creatorgrid.io
    const creatorsUser = await ctx.db
      .query("users")
      .withIndex("email", (q) => q.eq("email", "creators@creatorgrid.io"))
      .unique();
    if (!creatorsUser) {
      throw new ConvexError("No user found with email creators@creatorgrid.io");
    }
    const creatorsUserId = creatorsUser._id;

    // 2. Collect all apps
    const allApps = await ctx.db.query("apps").collect();

    let addedCount = 0;

    for (const app of allApps) {
      // 3. Check if this user is already an admin for this app via appFounders
      const existingAdmin = await ctx.db
        .query("appFounders")
        .withIndex("by_user_and_app", (q) =>
          q.eq("userId", creatorsUserId).eq("appId", app._id),
        )
        .unique();
      if (!existingAdmin) {
        await ctx.db.insert("appFounders", {
          userId: creatorsUserId,
          appId: app._id,
          role: "admin",
        });
        addedCount += 1;
      }
    }

    return {
      message: `Added "creators@creatorgrid.io" as admin to ${addedCount} apps.`,
      updatedApps: addedCount,
      totalApps: allApps.length,
    };
  },
});
