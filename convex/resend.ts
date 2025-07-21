import { internalAction, internalQuery } from "./_generated/server";

import { Resend } from "resend";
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
          // Add 2 second delay between each contact creation
          await new Promise((resolve) => setTimeout(resolve, 1000));
        } catch (error) {
          console.error(`Failed to add contact ${user.email}:`, error);
        }
      }
    }

    return { success: true };
  },
});
