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
}

REQUIREMENTS:
1. Start with the opening line exactly as provided (no quotation marks around it)
2. Continue naturally: Hook → Problem(s) → Solution → Call to Action
3. Keep it conversational and authentic
4. Use the exact app name: "${appInfo.split('"')[1] || "the app"}"
5. End with natural download encouragement (no "link in bio" or promo codes)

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

    const prompt = `You are an expert copywriter and social media strategist specializing in creating viral, high-converting content hooks for creator marketing campaigns.

Generate 20 unique and compelling OPENING LINES that creators will actually SAY as their first sentence in their videos. These are not video titles - they are the actual spoken words that grab attention within the first 3 seconds and make viewers stop scrolling.

CRITICAL REQUIREMENT: Every hook MUST be specifically tailored to ${app.name} and its actual functionality. Do NOT create generic hooks that could apply to any app.

BAD EXAMPLES (never do this):
- "This app is free for a limited time, go download it now!"
- "You need to try this app right now!"
- "This app will change your life!"
- "Download this before it's too late!"

GOOD EXAMPLES (app-specific functionality):
- "I've been meal prepping for years, but this calorie tracker just showed me I was eating 800 calories more than I thought."
- "So I connected my bank account to this budgeting app and it found $400 I was wasting on subscriptions I forgot about."
- "This photo editing app has a feature that removes backgrounds in one tap, and it's better than Photoshop's AI."

IMPORTANT: Each hook should be a complete, natural sentence that a creator would confidently speak directly to their audience at the start of their video, AND it must reference specific functionality, benefits, or use cases of ${app.name}.

CAMPAIGN CONTEXT:
- App Name: ${app.name}
- App Description: ${app.description}
- Campaign Type: ${campaign.type}
- Campaign Name: ${campaign.name}
${campaign.creatorBrief ? `- Creator Brief: ${campaign.creatorBrief}` : ""}
${campaign.validationRequirements ? `- Requirements: ${campaign.validationRequirements}` : ""}

MANDATORY REQUIREMENTS FOR EACH HOOK:
1. Must reference specific features, benefits, or functionality of ${app.name}
2. Must incorporate details from the app description above
3. Must sound natural when spoken aloud by a real person
4. Must avoid generic promotional language that could apply to any app
5. Must create curiosity about ${app.name}'s specific value proposition
6. Must flow naturally into demonstrating ${app.name}'s unique capabilities
7. Must be contextually relevant to what ${app.name} actually does

HOOK TYPES TO USE (vary across different types, but always app-specific):

1. QUESTION HOOKS - Start with intriguing questions about specific app functionality
   Example: "What if I told you this free app could help you lose 20 pounds without counting calories?"

2. BOLD CLAIM HOOKS - Make surprising statements about specific app performance
   Example: "I tested 30 budgeting apps and this one made me save $3,000 in six months."

3. STORY/PERSONAL HOOKS - Begin with relatable experiences using the specific app
   Example: "Six months ago, I was terrible at taking photos, but this app turned me into an Instagram photographer."

4. PROBLEM/PAIN POINT HOOKS - Address specific frustrations this app solves
   Example: "If you're tired of awkward silences in group chats, this messaging app will change everything."

5. TRANSFORMATION HOOKS - Show dramatic before/after scenarios using this app
   Example: "I went from gaining weight every month to losing 15 pounds just by using this calorie tracker."

6. SECRET/INSIDER HOOKS - Reveal hidden knowledge about this specific app
   Example: "There's a travel booking trick that flight attendants use to save hundreds on every trip."

7. CONTROVERSY/DEBATE HOOKS - Challenge opinions specifically about this app category
   Example: "Everyone's using expensive photo editors, but this free app produces better results than Photoshop."

8. TIME-SENSITIVE HOOKS - Create urgency around specific app benefits
   Example: "This shopping app is about to save you serious money, but only if you download it before Black Friday."

9. SOCIAL PROOF HOOKS - Leverage popularity with specific app metrics
   Example: "Two million people deleted their old fitness apps last month and switched to this one."

10. COMPARISON HOOKS - Position against specific alternatives with real differentiators
    Example: "Forget Spotify - this music app pays artists 10x more and costs half the price."

SPEAKING STYLE REQUIREMENTS:
1. Each hook must sound natural when spoken aloud
2. Use conversational language, not formal or written text
3. Include natural speech patterns and contractions (I'm, you're, don't, etc.)
4. Make it feel like the creator is talking directly to a friend
5. Avoid overly salesy or promotional language
6. Use "I," "you," and "this" to create personal connection
7. Each hook should flow naturally into explaining ${app.name}'s specific features
8. Length: 8-25 words - long enough to include specific details, short enough to grab attention
9. End with natural stopping points that make viewers want to hear more about ${app.name}
10. Sound authentic and believable, not scripted or fake

Generate 20 opening lines that span across different hook types, emotions, and angles. Each should be designed to stop the scroll and compel immediate viewing while naturally leading to showcasing ${app.name}'s specific functionality as an essential solution.

CRITICAL: Every hook must be impossible to use for any other app because it specifically references ${app.name}'s unique features, benefits, or use cases. If a hook could work for multiple apps, it's not specific enough.

Examples of the natural speaking style we want (note how each is app-specific):
- "Okay, so I've been using this meal planning app for three weeks, and it just told me exactly why I've been gaining weight."
- "You guys, I have to show you this budgeting feature that automatically negotiates my bills down."
- "I'm about to reveal how this photo app's AI face-swap feature is so realistic it's actually scary."`;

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
