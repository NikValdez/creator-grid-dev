import { action, internalQuery } from "./_generated/server";

import { Resend } from "resend";
import { internal } from "./_generated/api";

const resend = new Resend(process.env.AUTH_RESEND_KEY);

export const getAllUsersBackend = internalQuery({
  args: {},
  handler: async (ctx) => {
    return await ctx.db.query("users").collect();
  },
});

export const addUsersToResendContacts = action({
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
          await new Promise((resolve) => setTimeout(resolve, 2000));
        } catch (error) {
          console.error(`Failed to add contact ${user.email}:`, error);
        }
      }
    }

    return { success: true };
  },
});
