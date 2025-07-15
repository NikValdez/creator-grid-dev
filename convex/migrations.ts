import { internalMutation } from "@cvx/_generated/server";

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
