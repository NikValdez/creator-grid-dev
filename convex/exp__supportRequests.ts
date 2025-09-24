import { internalAction, mutation } from "./_generated/server";

import { internal } from "./_generated/api";
import { renderSupportRequestEmail } from "./email/templates/supportRequestEmail";
import { sendEmail } from "./email";
import { v } from "convex/values";

/**
 * Send support request directly via email (no database storage)
 */
export const sendSupportRequest = mutation({
  args: {
    type: v.union(
      v.literal("feature_request"),
      v.literal("bug"),
      v.literal("other"),
    ),
    subject: v.string(),
    description: v.string(),
    attachments: v.optional(
      v.array(
        v.object({
          storageId: v.id("_storage"),
          filename: v.string(),
          contentType: v.string(),
          size: v.number(),
        }),
      ),
    ),
    email: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    // Get current user info if authenticated
    const identity = await ctx.auth.getUserIdentity();
    let userName = undefined;
    let userEmail = args.email;
    let creatorHandle = undefined;
    let creatorPlatform = undefined;

    if (identity) {
      const user = await ctx.db
        .query("users")
        .withIndex("email", (q) => q.eq("email", identity.email))
        .unique();

      if (user) {
        userName = user.name;
        userEmail = userEmail || identity.email || user.email;

        // Try to find associated creator profile
        const creator = await ctx.db
          .query("creators")
          .withIndex("by_user", (q) => q.eq("userId", user._id))
          .first();

        if (creator) {
          const creatorProfile = await ctx.db
            .query("exp__creatorProfile")
            .withIndex("byCreatorId", (q) => q.eq("creatorId", creator._id))
            .first();

          if (creatorProfile) {
            creatorHandle = creatorProfile.handle;
            creatorPlatform = creatorProfile.platform;
          }
        }
      }
    }

    // Send email notification directly
    await ctx.scheduler.runAfter(
      0,
      internal.exp__supportRequests.sendSupportRequestEmail,
      {
        type: args.type,
        subject: args.subject,
        description: args.description,
        userEmail,
        userName,
        creatorHandle,
        creatorPlatform,
        attachments: args.attachments,
      },
    );

    return null;
  },
});

/**
 * Generate upload URL for support request attachments
 */
export const generateUploadUrl = mutation({
  args: {},
  returns: v.string(),
  handler: async (ctx) => {
    return await ctx.storage.generateUploadUrl();
  },
});

/**
 * Internal action to send support request email notification to team
 */
export const sendSupportRequestEmail = internalAction({
  args: {
    type: v.union(
      v.literal("feature_request"),
      v.literal("bug"),
      v.literal("other"),
    ),
    subject: v.string(),
    description: v.string(),
    userEmail: v.optional(v.string()),
    userName: v.optional(v.string()),
    creatorHandle: v.optional(v.string()),
    creatorPlatform: v.optional(v.string()),
    attachments: v.optional(
      v.array(
        v.object({
          storageId: v.id("_storage"),
          filename: v.string(),
          contentType: v.string(),
          size: v.number(),
        }),
      ),
    ),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    // Generate a unique request ID for tracking
    const requestId = `SR-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

    // Generate storage URLs for attachments instead of base64 content
    let attachmentInfo = undefined;

    if (args.attachments && args.attachments.length > 0) {
      attachmentInfo = [];

      for (const attachment of args.attachments) {
        try {
          // Generate storage URL for the attachment
          const storageUrl = await ctx.storage.getUrl(attachment.storageId);

          if (storageUrl) {
            attachmentInfo.push({
              filename: attachment.filename,
              contentType: attachment.contentType,
              size: attachment.size,
              storageUrl: storageUrl,
            });
          }
        } catch (error) {
          console.error(
            `Failed to generate storage URL for attachment ${attachment.filename}:`,
            error,
          );
          // Continue with other attachments
        }
      }
    }

    // Prepare email content
    const emailHtml = renderSupportRequestEmail({
      type: args.type,
      subject: args.subject,
      description: args.description,
      userEmail: args.userEmail,
      userName: args.userName,
      creatorHandle: args.creatorHandle,
      creatorPlatform: args.creatorPlatform,
      attachments: attachmentInfo,
      requestId,
    });

    // Send email to team
    await sendEmail({
      to: "creatorgrid-grow-supp-aaaarm4vdjddhfnrpiz44pff44@creatorgridworkspace.slack.com",
      subject: `[${args.type.toUpperCase()}] ${args.subject}`,
      html: emailHtml,
    });

    return null;
  },
});
