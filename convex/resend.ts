import { Resend } from "resend";
import { query } from "./_generated/server";

const resend = new Resend(process.env.AUTH_RESEND_KEY);

export const addUsersToResendContacts = query({
  args: {},
  handler: async (ctx) => {
    if (process.env.NODE_ENVIRONMENT !== "production") {
      console.log("Should only run in prod");
      return;
    }
    // Get all users from the database
    const users = await ctx.db.query("users").collect();

    // Add each user as a contact in Resend
    for (const user of users) {
      if (!user.email) {
        continue;
      } else {
        try {
          await resend.contacts.create({
            email: user.email,
            firstName: user.name?.split(" ")[0] || "",
            lastName: user.name?.split(" ")[1] || "",
            unsubscribed: false,
            audienceId: "b72d8545-1bfa-4bbd-80c3-cba9a05c40fb",
          });
        } catch (error) {
          console.error(`Failed to add contact ${user.email}:`, error);
        }
      }
    }

    return { success: true };
  },
});
