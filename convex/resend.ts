import { Doc, Id } from "./_generated/dataModel";
import { internalAction, internalQuery } from "./_generated/server";

import { Resend } from "resend";
import { calculateEarningsForContract } from "./helpers";
import { internal } from "./_generated/api";
import { v } from "convex/values";

const resend = new Resend(process.env.AUTH_RESEND_KEY);

export const getAllUsersBackend = internalQuery({
  args: {},
  handler: async (ctx) => {
    return await ctx.db.query("users").collect();
  },
});

export const addSingleUserToResendContacts = internalAction({
  args: {
    userId: v.id("users"),
  },
  handler: async (ctx, args) => {
    const user = await ctx.runQuery(internal.stripe.PREAUTH_getUserById, {
      userId: args.userId,
    });

    if (!user || !user.email) {
      throw new Error("User not found or no email");
    }

    const res = await resend.contacts.create({
      email: user.email,
      firstName: user.name?.split(" ")[0] || "",
      lastName: user.name?.split(" ")[1] || "",
      unsubscribed: false,
      audienceId: "b72d8545-1bfa-4bbd-80c3-cba9a05c40fb",
    });

    console.log("Added", user.email, "to Resend email list");

    return res;
  },
});

export const addUserEmailToAudience = internalAction({
  args: {
    user: v.id("users"),
    audienceId: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await ctx.runQuery(internal.stripe.PREAUTH_getUserById, {
      userId: args.user,
    });

    if (!user || !user.email) {
      throw new Error("User not found or no email");
    }

    const res = await resend.contacts.create({
      email: user.email,
      firstName: user.name?.split(" ")[0] || "",
      lastName: user.name?.split(" ")[1] || "",
      unsubscribed: false,
      audienceId: args.audienceId,
    });

    return res;
  },
});

export const getCampaignContractsWithVideos = internalQuery({
  args: {
    campaignId: v.id("campaigns"),
  },
  handler: async (ctx, args) => {
    const contractsWithVideos: (Doc<"creatorContracts"> & {
      videos: Doc<"contractVideos">[];
    } & { user: Doc<"users"> })[] = [];
    const contracts = await ctx.db
      .query("creatorContracts")
      .withIndex("by_campaign", (q) => q.eq("campaignId", args.campaignId))
      .collect();

    for (const contract of contracts) {
      const videos = await ctx.db
        .query("contractVideos")
        .withIndex("by_contract", (q) => q.eq("contractId", contract._id))
        .collect();
      const creator = await ctx.db.get(contract.creatorId);
      if (!creator) {
        continue;
      }
      const user = await ctx.db.get(creator.userId);
      if (!user) {
        continue;
      }
      contractsWithVideos.push({ ...contract, videos, user });
    }

    return contractsWithVideos;
  },
});

export const addFirstCampaignAudiencePayoutUnderAbove100USD = internalAction({
  args: {},
  handler: async (ctx) => {
    const under10 = await resend.audiences.create({
      name: "Voicepal Creator Challenge - Under $10, Greater than $0",
    });
    // const above10 = await resend.audiences.create({
    //   name: "Voicepal Creator Challenge - Above $10",
    // });

    if (!under10.data?.id) {
      throw new Error("Failed to create audiences");
    }

    const under10AudienceId = under10.data.id;
    // const above10AudienceId = above10.data.id;

    console.log("Created audiences", under10AudienceId);

    const contracts = await ctx.runQuery(
      internal.resend.getCampaignContractsWithVideos,
      {
        campaignId: "nd7f46a8fdvef2b71s7m4tpgkn7kr5cg" as Id<"campaigns">,
      },
    );

    for (const contract of contracts) {
      const earnings = calculateEarningsForContract(contract, contract.videos);
      const totalEarnings =
        earnings.earningsFlatFee +
        earnings.earningsPerVideoBonus +
        earnings.earningsCPM;

      if (totalEarnings <= 10 && totalEarnings > 0) {
        await ctx.runAction(internal.resend.addUserEmailToAudience, {
          user: contract.user._id,
          audienceId: under10AudienceId,
        });
        console.log(
          `User ${contract.user.name} (${contract.user.email}) earned $${totalEarnings.toFixed(2)}`,
        );
        await new Promise((resolve) => setTimeout(resolve, 1000));
        //   } else if (totalEarnings > 10) {
        //     await ctx.runAction(internal.resend.addUserEmailToAudience, {
        //       user: contract.user._id,
        //       audienceId: above10AudienceId,
        //     });
        //     console.log(
        //       `User ${contract.user.name} (${contract.user.email}) earned $${totalEarnings.toFixed(2)}`,
        //     );
        //     await new Promise((resolve) => setTimeout(resolve, 1000));
      } else {
        // do nothing if earnings are 0
        console.log(
          `User ${contract.user.name} (${contract.user.email}) earned $0. Skipping...`,
        );
      }
    }
  },
});

export const addUsersToResendContacts = internalAction({
  args: {},
  handler: async (ctx) => {
    if (process.env.NODE_ENVIRONMENT !== "production") {
      console.log("Should only run in prod");
      return;
    }
    // Get all users from the database
    const users = await ctx.runQuery(internal.resend.getAllUsersBackend);

    // Add each user as a contact in Resend
    for (const user of users) {
      console.log(user);
      if (!user.email) {
        console.log("No email");
        continue;
      } else {
        try {
          const res = await resend.contacts.create({
            email: user.email,
            firstName: user.name?.split(" ")[0] || "",
            lastName: user.name?.split(" ")[1] || "",
            unsubscribed: false,
            audienceId: "b72d8545-1bfa-4bbd-80c3-cba9a05c40fb",
          });
          console.log(res);
          // Add 1 second delay between each contact creation
          await new Promise((resolve) => setTimeout(resolve, 1000));
        } catch (error) {
          console.error(`Failed to add contact ${user.email}:`, error);
        }
      }
    }

    return { success: true };
  },
});
