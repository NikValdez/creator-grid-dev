import { ConvexError, v } from "convex/values";
import { GoogleGenAI, Type, createUserContent } from "@google/genai";
import { HOUR, MINUTE, RateLimiter } from "@convex-dev/rate-limiter";
import { action, internalQuery, mutation, query } from "./_generated/server";

import { Id } from "./_generated/dataModel";
import { components } from "./_generated/api";
import { getAuthUserId } from "@convex-dev/auth/server";
import { internal } from "./_generated/api";

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY || "",
});

// Backend HTML sanitization function
const sanitizeHTML = (html: string): string => {
  // Define allowed tags and remove any tags not in this list
  const allowedTags = [
    "strong",
    "em",
    "br",
    "p",
    "ul",
    "ol",
    "li",
    "h1",
    "h2",
    "h3",
    "h4",
    "h5",
    "h6",
  ];

  // Remove any script tags and their content completely
  let sanitized = html.replace(/<script[^>]*>.*?<\/script>/gis, "");

  // Remove any on* event attributes (onclick, onload, etc.)
  sanitized = sanitized.replace(/\s+on\w+\s*=\s*["'][^"']*["']/gi, "");

  // Remove any javascript: protocols
  sanitized = sanitized.replace(/javascript:/gi, "");

  // Remove any style attributes (optional, for extra security)
  sanitized = sanitized.replace(/\s+style\s*=\s*["'][^"']*["']/gi, "");

  // Remove any tags that aren't in our allowed list
  sanitized = sanitized.replace(
    /<\/?([a-zA-Z][a-zA-Z0-9]*)[^>]*>/g,
    (_, tagName) => {
      const tag = tagName.toLowerCase();
      if (allowedTags.includes(tag)) {
        // For allowed tags, remove all attributes except for basic ones
        if (tag === "br") {
          return "<br>";
        }
        return `<${tag}>`;
      }
      return ""; // Remove disallowed tags
    },
  );

  // Handle closing tags
  sanitized = sanitized.replace(/<\/([a-zA-Z][a-zA-Z0-9]*)>/g, (_, tagName) => {
    const tag = tagName.toLowerCase();
    if (allowedTags.includes(tag) && tag !== "br") {
      return `</${tag}>`;
    }
    return "";
  });

  return sanitized;
};

const rateLimiter = new RateLimiter(components.rateLimiter, {
  // AI generation rate limits
  generateCompleteScript: { kind: "fixed window", rate: 10, period: HOUR },
  rewriteScript: { kind: "fixed window", rate: 30, period: HOUR },
  generateHooks: { kind: "fixed window", rate: 5, period: 30 * MINUTE },
});

// Internal queries for actions to access database
export const getHookById = internalQuery({
  args: { hookId: v.id("creatorHooks") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.hookId);
  },
});

export const getCreatorById = internalQuery({
  args: { creatorId: v.id("creators") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.creatorId);
  },
});

export const getCreatorByUserId = internalQuery({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("creators")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .first();
  },
});

export const getUserById = internalQuery({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.userId);
  },
});

export const getCampaignById = internalQuery({
  args: { campaignId: v.id("campaigns") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.campaignId);
  },
});

export const getAppById = internalQuery({
  args: { appId: v.id("apps") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.appId);
  },
});

// Helper function to check if user has active contract for campaign
export const checkActiveContract = internalQuery({
  args: {
    userId: v.id("users"),
    campaignId: v.id("campaigns"),
  },
  handler: async (ctx, args) => {
    // Get the creator for this user
    const creator = await ctx.db
      .query("creators")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .first();

    if (!creator) {
      return null;
    }

    // Find active contract for this creator and campaign
    const activeContract = await ctx.db
      .query("creatorContracts")
      .withIndex("by_campaign_and_creator", (q) =>
        q.eq("campaignId", args.campaignId).eq("creatorId", creator._id),
      )
      .filter((q) => q.eq(q.field("status"), "active"))
      .first();

    return activeContract;
  },
});

// Helper function to validate campaign access for authenticated user
const validateCampaignAccess = async (
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  ctx: any,
  userId: Id<"users">,
  campaignId: Id<"campaigns">,
) => {
  const activeContract = await ctx.runQuery(
    internal.hooks.checkActiveContract,
    {
      userId,
      campaignId,
    },
  );

  if (!activeContract) {
    throw new ConvexError(
      "You must have an active partnership contract with this campaign to access AI content creation features.",
    );
  }

  return activeContract;
};

export const saveCreatorHook = mutation({
  args: {
    campaignId: v.optional(v.id("campaigns")),
    scriptContent: v.string(),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    // Get the creator for this user
    const creator = await ctx.db
      .query("creators")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();

    if (!creator) {
      throw new ConvexError("Creator profile not found for this user");
    }

    // Validate campaign access if campaignId is provided
    if (args.campaignId) {
      await validateCampaignAccess(ctx, userId, args.campaignId);
    }

    // Sanitize script content before saving
    const sanitizedScriptContent = sanitizeHTML(args.scriptContent);

    return await ctx.db.insert("creatorHooks", {
      creatorId: creator._id,
      campaignId: args.campaignId,
      scriptContent: sanitizedScriptContent,
    });
  },
});

export const getCreatorHooks = query({
  args: {
    campaignId: v.optional(v.id("campaigns")),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    // Get the creator for this user
    const creator = await ctx.db
      .query("creators")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();

    if (!creator) {
      throw new ConvexError("Creator profile not found for this user");
    }

    // Validate campaign access if campaignId is provided
    if (args.campaignId) {
      await validateCampaignAccess(ctx, userId, args.campaignId);
    }

    if (args.campaignId) {
      return await ctx.db
        .query("creatorHooks")
        .withIndex("by_creator_and_campaign", (q) =>
          q.eq("creatorId", creator._id).eq("campaignId", args.campaignId),
        )
        .collect();
    }

    return await ctx.db
      .query("creatorHooks")
      .withIndex("by_creator", (q) => q.eq("creatorId", creator._id))
      .collect();
  },
});

export const getPreviousScripts = query({
  args: {
    campaignId: v.optional(v.id("campaigns")),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    // Get the creator for this user
    const creator = await ctx.db
      .query("creators")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();

    if (!creator) {
      throw new ConvexError("Creator profile not found for this user");
    }

    // Validate campaign access if campaignId is provided
    if (args.campaignId) {
      await validateCampaignAccess(ctx, userId, args.campaignId);
    }

    let query = ctx.db
      .query("creatorHooks")
      .withIndex("by_creator", (q) => q.eq("creatorId", creator._id));

    if (args.campaignId) {
      query = ctx.db
        .query("creatorHooks")
        .withIndex("by_creator_and_campaign", (q) =>
          q.eq("creatorId", creator._id).eq("campaignId", args.campaignId),
        );
    }

    const hooks = await query.collect();

    // Filter to only return hooks that have scriptContent
    return hooks
      .filter((hook) => hook.scriptContent)
      .sort((a, b) => b._creationTime - a._creationTime); // Most recent first
  },
});

// New simplified function that generates a complete script
export const generateCompleteScript = action({
  args: {
    hookId: v.id("creatorHooks"),
    previousScript: v.optional(v.string()),
  },
  handler: async (ctx, args): Promise<string> => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    // Rate limiting: 10 script generations per hour per user
    try {
      await rateLimiter.limit(ctx, "generateCompleteScript", {
        key: userId,
        throws: true,
      });
    } catch (error) {
      if (error instanceof ConvexError && error.data?.kind === "RateLimited") {
        const retryAfter = new Date(Date.now() + error.data.retryAfter);
        throw new ConvexError(
          `You've reached your limit of 10 script generations per hour. Please try again after ${retryAfter.toLocaleTimeString()}.`,
        );
      }
      throw error;
    }

    const hook = await ctx.runQuery(internal.hooks.getHookById, {
      hookId: args.hookId,
    });
    if (!hook) {
      throw new ConvexError("Hook not found");
    }

    // Get creator from the hook
    const creator = await ctx.runQuery(internal.hooks.getCreatorById, {
      creatorId: hook.creatorId,
    });
    if (!creator) {
      throw new ConvexError("Creator not found");
    }

    // Verify the user owns this creator account
    if (creator.userId !== userId) {
      throw new ConvexError(
        "Unauthorized: You can only generate scripts for your own hooks",
      );
    }

    // Validate campaign access if hook has campaignId
    if (hook.campaignId) {
      await validateCampaignAccess(ctx, userId, hook.campaignId);
    }

    // Get user information
    const user = await ctx.runQuery(internal.hooks.getUserById, {
      userId: creator.userId,
    });
    if (!user) {
      throw new ConvexError("User not found");
    }

    // Get campaign and app information
    let campaignInfo = "";
    let appInfo = "";

    if (hook.campaignId) {
      const campaign = await ctx.runQuery(internal.hooks.getCampaignById, {
        campaignId: hook.campaignId,
      });

      if (campaign) {
        campaignInfo = `Campaign: "${campaign.name}"${campaign.creatorBrief ? `\nCampaign Brief: ${campaign.creatorBrief}` : ""}`;

        const app = await ctx.runQuery(internal.hooks.getAppById, {
          appId: campaign.appId,
        });

        if (app) {
          appInfo = `App Name: "${app.name}"${app.description ? `\nApp Description: ${app.description}` : ""}`;
        }
      }
    }

    // Add previous script context if provided
    const previousScriptContext = args.previousScript
      ? `\n\nPREVIOUS SCRIPT TO AVOID REPEATING:\n${args.previousScript}\n\nIMPORTANT: Generate a completely different script with new angles, examples, and approaches. Do NOT repeat the same structure, examples, or talking points from the previous script above.`
      : "";

    // Generate a complete short-form script using AI
    const prompt = `You are an expert content creator. Generate a complete, engaging short-form video script that starts with the opening line provided below:

Opening Line: ${hook.scriptContent}

${
  appInfo
    ? `\nAPP CONTEXT:
${appInfo}`
    : ""
}

${
  campaignInfo
    ? `\nCAMPAIGN CONTEXT:
${campaignInfo}`
    : ""
}${previousScriptContext}

REQUIREMENTS:
1. Start with the opening line exactly as provided (no quotation marks around it)
2. Continue naturally: Hook → Problem(s) → Solution → Call to Action
3. Keep it conversational and authentic
4. Use the exact app name: "${appInfo.split('"')[1] || "the app"}"
5. End with natural download encouragement (no "link in bio" or promo codes)${args.previousScript ? "\n6. CRITICAL: Create a completely different approach, use new examples, different emotional angles, and fresh supporting evidence" : ""}

CRITICAL FORMATTING RULES:
- 95% of your script should be NORMAL TEXT (no em tags, no italics)
- ONLY use <em> for brief physical actions: <em>holds phone</em><br>
- Use <strong> sparingly for key words
- Use <br> for line breaks
- Do NOT use <p> tags
- The person speaking the script should NOT be in italics

WHAT SHOULD BE IN ITALICS (very rare):
- <em>holds up phone</em><br>
- <em>taps screen</em><br>
- <em>shows app</em><br>

WHAT SHOULD NOT BE IN ITALICS (most of your script):
- All dialogue and speaking parts
- Problems, solutions, explanations
- Calls to action
- Everything the person actually says

CORRECT EXAMPLE:
I've been struggling with my morning routine for years.<br><br>

<em>shows phone screen</em><br>
But then I found this productivity app called TimeWise. It completely changed everything! Now I wake up naturally, get more done, and actually feel <strong>energized</strong>.<br><br>

<em>taps screen</em><br>
The best part? It learns your habits and creates a personalized schedule. You should definitely give TimeWise a try.

Return only the script with proper HTML formatting.`;

    const genResponse = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: createUserContent([prompt]),
    });

    if (!genResponse.text) {
      throw new ConvexError("Failed to generate script. Please try again.");
    }

    // Sanitize AI-generated content before returning
    const sanitizedScript = sanitizeHTML(genResponse.text.trim());
    return sanitizedScript;
  },
});

// New simplified rewrite function for the complete script
export const rewriteScriptText = action({
  args: {
    originalText: v.string(),
    guidance: v.optional(v.string()),
    fullScriptContent: v.string(),
    campaignId: v.optional(v.id("campaigns")), // Add campaignId for validation
  },
  handler: async (ctx, args): Promise<string> => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    // Rate limiting: 30 script rewrites per hour per user
    try {
      await rateLimiter.limit(ctx, "rewriteScript", {
        key: userId,
        throws: true,
      });
    } catch (error) {
      if (error instanceof ConvexError && error.data?.kind === "RateLimited") {
        const retryAfter = new Date(Date.now() + error.data.retryAfter);
        throw new ConvexError(
          `You've reached your limit of 30 script rewrites per hour. Please try again after ${retryAfter.toLocaleTimeString()}.`,
        );
      }
      throw error;
    }

    // Validate campaign access if campaignId is provided
    if (args.campaignId) {
      await validateCampaignAccess(ctx, userId, args.campaignId);
    }

    const guidanceText = args.guidance
      ? `\n\nSpecific guidance: "${args.guidance}"`
      : "";

    const prompt = `You are an expert content writer. Rewrite the following text to make it more engaging while keeping the same meaning and flow.

Selected Text to Rewrite: "${args.originalText}"${guidanceText}

Full Script Context: "${args.fullScriptContent}"

REQUIREMENTS:
1. Keep the core meaning intact
2. Make it more engaging and conversational
3. Maintain the same approximate length
4. Match the tone of the surrounding content
5. No "link in bio", promo codes, or engagement questions

FORMATTING RULES:
- Use <strong> for emphasis on important words/phrases
- Use <em> ONLY for stage directions like: <em>holds up phone</em><br>
- Use <br> for line breaks
- Stage directions should be brief and on their own lines
- Regular text should NOT be in italics

Return only the rewritten text with proper HTML formatting.`;

    const genResponse = await ai.models.generateContent({
      model: "gemini-2.0-flash",
      contents: createUserContent([prompt]),
    });

    if (!genResponse.text) {
      throw new ConvexError(
        "Failed to generate rewritten text. Please try again.",
      );
    }

    // Sanitize AI-generated content before returning
    const sanitizedText = sanitizeHTML(genResponse.text.trim());
    return sanitizedText;
  },
});

export const updateHookWithScript = mutation({
  args: {
    hookId: v.id("creatorHooks"),
    scriptContent: v.string(),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    // Get the hook and verify ownership
    const hook = await ctx.db.get(args.hookId);
    if (!hook) {
      throw new ConvexError("Hook not found");
    }

    // Verify the hook belongs to a creator owned by the user
    const creator = await ctx.db.get(hook.creatorId);
    if (!creator) {
      throw new ConvexError("Creator not found");
    }

    if (creator.userId !== userId) {
      throw new ConvexError("Unauthorized: You can only update your own hooks");
    }

    // Validate campaign access if hook has campaignId
    if (hook.campaignId) {
      await validateCampaignAccess(ctx, userId, hook.campaignId);
    }

    // Sanitize script content before saving
    const sanitizedScriptContent = sanitizeHTML(args.scriptContent);

    await ctx.db.patch(args.hookId, {
      scriptContent: sanitizedScriptContent,
    });
  },
});

export const deleteHook = mutation({
  args: {
    hookId: v.id("creatorHooks"),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    // Get the hook and verify ownership
    const hook = await ctx.db.get(args.hookId);
    if (!hook) {
      throw new ConvexError("Hook not found");
    }

    // Verify the hook belongs to a creator owned by the user
    const creator = await ctx.db.get(hook.creatorId);
    if (!creator) {
      throw new ConvexError("Creator not found");
    }

    if (creator.userId !== userId) {
      throw new ConvexError("Unauthorized: You can only delete your own hooks");
    }

    // Validate campaign access if hook has campaignId
    if (hook.campaignId) {
      await validateCampaignAccess(ctx, userId, hook.campaignId);
    }

    await ctx.db.delete(args.hookId);
  },
});

export const generateHooksForCampaign = action({
  args: {
    campaignId: v.id("campaigns"),
    appId: v.id("apps"),
  },
  handler: async (ctx, args) => {
    // Authenticate the user
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    // Rate limiting: 5 hook generations every 30 minutes per user
    try {
      await rateLimiter.limit(ctx, "generateHooks", {
        key: userId,
        throws: true,
      });
    } catch (error) {
      if (error instanceof ConvexError && error.data?.kind === "RateLimited") {
        const retryAfter = new Date(Date.now() + error.data.retryAfter);
        throw new ConvexError(
          `You've reached your limit of 5 hook generations every 30 minutes. Please try again after ${retryAfter.toLocaleTimeString()}.`,
        );
      }
      throw error;
    }

    // Get campaign details
    const campaign = await ctx.runQuery(
      internal.campaigns.getCampaignInternal,
      {
        campaignId: args.campaignId,
      },
    );

    if (!campaign) {
      throw new ConvexError("Campaign not found");
    }

    // Get app details
    const app = await ctx.runQuery(internal.apps.getAppInternal, {
      appId: args.appId,
    });

    if (!app) {
      throw new ConvexError("App not found");
    }

    const prompt = `Create 20 viral opening lines for creators promoting ${app.name}.

APP INFO:
- Name: ${app.name}
- What it does: ${app.description}
- Campaign: ${campaign.name}
${campaign.creatorBrief ? `- Brief: ${campaign.creatorBrief}` : ""}

REQUIREMENTS:
• Each hook is the EXACT FIRST SENTENCE creators say on camera
• Must be specific to ${app.name} - mention its unique features
• 10-20 words max
• Create mystery and intrigue
• Sound natural when spoken aloud

MYSTERY EXAMPLES:
✅ "This budgeting app just found $300 I was wasting and I had no idea"
✅ "I tested this photo editor's new feature and it's honestly terrifying"
✅ "This meal tracker revealed why I've been gaining weight every month"

❌ Avoid generic: "This app will change your life"
❌ Don't be salesy: "Download now before it's too late"

Focus on specific ${app.name} functionality that creates curiosity without revealing everything.`;

    const genResponse = await ai.models.generateContent({
      model: "gemini-2.0-flash",
      contents: createUserContent([prompt]),
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.STRING,
            description: "The actual opening line the creator will say",
          },
        },
      },
    });

    if (!genResponse.text) {
      throw new ConvexError("Failed to generate hooks");
    }

    try {
      // With structured output, the response should already be valid JSON
      const hooksData = JSON.parse(genResponse.text);
      return hooksData;
    } catch (error) {
      throw new ConvexError("Failed to parse structured output: " + error);
    }
  },
});
