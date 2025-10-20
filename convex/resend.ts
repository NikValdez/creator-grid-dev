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

export const getOnboardedUsersWithoutCampaigns = internalQuery({
  args: {
    cursor: v.union(v.string(), v.null()),
    numItems: v.number(),
  },
  handler: async (ctx, args) => {
    // Get users in batches for efficient processing
    const { page, continueCursor, isDone } = await ctx.db
      .query("users")
      .order("desc")
      .paginate(args);

    if (page.length === 0) {
      console.log("No more users to process");
      return { users: [], continueCursor, isDone };
    }

    const onboardedUsersWithoutCampaigns: (Doc<"users"> & {
      creator: Doc<"creators">;
    })[] = [];

    for (const user of page) {
      // Skip users who haven't completed onboarding (no howDidYouHearAboutUs)
      if (!user.howDidYouHearAboutUs || !user.email) {
        continue;
      }

      // Get the creator associated with this user
      const creator = await ctx.db
        .query("creators")
        .withIndex("by_user", (q) => q.eq("userId", user._id))
        .first();

      if (!creator) {
        continue;
      }

      // Check if this creator has any contracts (campaign participation)
      const contracts = await ctx.db
        .query("creatorContracts")
        .withIndex("by_creator", (q) => q.eq("creatorId", creator._id))
        .collect();

      // Check if this creator has any applications (campaign applications)
      const applications = await ctx.db
        .query("creatorApplications")
        .withIndex("by_creator", (q) => q.eq("creatorId", creator._id))
        .collect();

      // If no contracts and no applications, they haven't joined any campaigns
      if (contracts.length === 0 && applications.length === 0) {
        onboardedUsersWithoutCampaigns.push({ ...user, creator });
      }
    }

    return { users: onboardedUsersWithoutCampaigns, continueCursor, isDone };
  },
});

export const createOnboardedUsersWithoutCampaignsAudience = internalAction({
  args: {
    audienceName: v.optional(v.string()),
    audienceId: v.optional(v.string()),
    cursor: v.optional(v.union(v.string(), v.null())),
    numItems: v.optional(v.number()),
  },
  handler: async (
    ctx,
    args,
  ): Promise<{
    success: boolean;
    audienceId: string;
    audienceName: string;
    usersAdded: number;
    continueCursor?: string | null;
    isDone?: boolean;
  }> => {
    const audienceName =
      args.audienceName || "Onboarded Users - No Campaigns Joined";
    const numItems = args.numItems || 100;

    let audienceId = args.audienceId;

    // Create the audience in Resend if not provided
    if (!audienceId) {
      const audience = await resend.audiences.create({
        name: audienceName,
      });

      if (!audience.data?.id) {
        throw new Error("Failed to create audience");
      }

      audienceId = audience.data.id;
      console.log(`Created audience "${audienceName}" with ID: ${audienceId}`);
    }

    // Get onboarded users who haven't joined any campaigns in batches
    const result = await ctx.runQuery(
      internal.resend.getOnboardedUsersWithoutCampaigns,
      {
        cursor: args.cursor || null,
        numItems,
      },
    );

    const usersWithoutCampaigns = result.users;
    console.log(
      `Processing ${usersWithoutCampaigns.length} onboarded users who haven't joined any campaigns`,
    );

    let usersAdded = 0;

    // Add each user to the audience
    for (const user of usersWithoutCampaigns) {
      try {
        if (!user.email) {
          console.log(`Skipping user ${user._id} - no email`);
          continue;
        }

        // Add existing contact to the audience
        await resend.contacts.create({
          email: user.email,
          firstName: user.name?.split(" ")[0] || "",
          lastName: user.name?.split(" ")[1] || "",
          unsubscribed: false,
          audienceId: audienceId,
        });

        console.log(`Added ${user.email} to audience "${audienceName}"`);
        usersAdded++;

        // Add 1 second delay between each contact addition to avoid rate limits
        await new Promise((resolve) => setTimeout(resolve, 1000));
      } catch (error) {
        console.error(
          `Failed to add contact ${user.email} to audience:`,
          error,
        );
      }
    }

    // Schedule next batch recursively if not done
    if (!result.isDone) {
      await ctx.scheduler.runAfter(
        0,
        internal.resend.createOnboardedUsersWithoutCampaignsAudience,
        {
          audienceName,
          audienceId,
          cursor: result.continueCursor,
          numItems,
        },
      );
    }

    return {
      success: true,
      audienceId,
      audienceName,
      usersAdded,
      continueCursor: result.continueCursor,
      isDone: result.isDone,
    };
  },
});
