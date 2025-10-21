import { ConvexError, v } from "convex/values";
import {
  GoogleGenAI,
  createPartFromUri,
  createUserContent,
} from "@google/genai";
import { HOUR, RateLimiter } from "@convex-dev/rate-limiter";
import {
  action,
  internalAction,
  internalMutation,
  internalQuery,
  mutation,
  query,
} from "./_generated/server";
import { api, internal } from "./_generated/api";

import { Id } from "./_generated/dataModel";
import { components } from "./_generated/api";
import { getAuthUserId } from "@convex-dev/auth/server";
import { isValidStorageId } from "./helpers";

const rateLimiter = new RateLimiter(components.rateLimiter, {
  processCreatorProfile: { kind: "fixed window", rate: 20, period: HOUR },
});

// Helper function to download and store an image from URL
export const exp__downloadAndStoreImage = internalAction({
  args: {
    imageUrl: v.string(),
    filename: v.optional(v.string()),
  },
  handler: async (ctx, args): Promise<Id<"_storage"> | null> => {
    try {
      console.log(`Attempting to download image from: ${args.imageUrl}`);

      // Download the image
      const response = await fetch(args.imageUrl);
      if (!response.ok) {
        console.error(
          `Failed to download image: ${response.status} ${response.statusText}`,
        );
        return null;
      }

      // Convert response to blob
      const blob = await response.blob();
      console.log(`Image blob size: ${blob.size} bytes, type: ${blob.type}`);

      // Store in Convex storage
      const storageId = await ctx.storage.store(blob);
      console.log(`Successfully stored image with ID: ${storageId}`);

      return storageId;
    } catch (error) {
      console.error("Error downloading and storing image:", error);
      return null;
    }
  },
});

// Helper function to convert channel ID to uploads playlist ID
// Channel ID format: UCxxxxxxxxxxxxxxxxxxxxxx
// Uploads playlist ID: UUxxxxxxxxxxxxxxxxxxxxxx (replace UC with UU)
const getUploadsPlaylistId = (channelId: string): string => {
  return channelId.replace(/^UC/, "UU");
};

export const exp__processCreatorProfileYT = action({
  args: {
    handle: v.string(),
  },
  handler: async (
    ctx,
    args,
  ): Promise<Id<"exp__creatorProfile"> | undefined> => {
    // Get the current user and their creator profile
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("User not authenticated");
    }

    // Rate limiting: 20 profile creations per hour per user
    try {
      await rateLimiter.limit(ctx, "processCreatorProfile", {
        key: userId,
        throws: true,
      });
    } catch (error) {
      if (error instanceof ConvexError && error.data?.kind === "RateLimited") {
        const retryAfter = new Date(Date.now() + error.data.retryAfter);
        throw new ConvexError(
          `You've reached your limit of 20 profile creations per hour. Please try again after ${retryAfter.toLocaleTimeString()}.`,
        );
      }
      throw error;
    }

    const user = await ctx.runQuery(api.app.getCurrentUser, {});
    const creatorId = user?.creator?._id;

    const existingProfile = await ctx.runQuery(
      api.exp__creatorInsights.exp__getCreatorProfile,
      {
        handle: args.handle,
        platform: "youtube",
      },
    );

    if (existingProfile) {
      console.log("Profile already exists, returning id", args.handle);
      return existingProfile._id;
    }

    // 1. Get creator profile and update db
    const response = await fetch(
      `https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&forHandle=${args.handle}&key=${process.env.YOUTUBE_API_KEY}`,
    );

    if (!response.ok) {
      throw new ConvexError("Failed to fetch creator profile");
    }

    console.log("Response", response);
    console.log("handle", args.handle);

    const data = await response.json();
    console.log("Data", data);
    const channel = data.items?.[0];
    console.log("Channel", channel);

    if (!channel) {
      throw new ConvexError("Creator profile not found");
    }

    console.log("Channel", channel);

    // Download and store the profile image
    let imageStorageId: Id<"_storage"> | null = null;
    if (channel.snippet.thumbnails?.high?.url) {
      console.log(
        `Downloading profile image for ${args.handle} from: ${channel.snippet.thumbnails.high.url}`,
      );
      imageStorageId = await ctx.runAction(
        internal.exp__creatorInsights.exp__downloadAndStoreImage,
        {
          imageUrl: channel.snippet.thumbnails.high.url,
          filename: `${args.handle}-profile.jpg`,
        },
      );
      console.log(`Image storage result for ${args.handle}:`, imageStorageId);
    }

    const profileData = {
      creatorId: creatorId,
      handle: args.handle,
      platform: "youtube",
      name: channel.snippet.title,
      image: imageStorageId || channel.snippet.thumbnails.high.url, // Fall back to URL if storage fails
      bio: channel.snippet.description,
      followers: parseInt(channel.statistics.subscriberCount),
      videos: parseInt(channel.statistics.videoCount),
    };

    const profileId = await ctx.runMutation(
      internal.exp__creatorInsights.exp__createUpdateCreatorProfile,
      {
        data: profileData,
      },
    );

    if (!profileId) {
      throw new ConvexError("Failed to create creator profile");
    }

    // 2. Get creator videos using PlaylistItems API (100x cheaper than Search API)
    const uploadsPlaylistId = getUploadsPlaylistId(channel.id);
    const videoIdsResponse = await fetch(
      `https://www.googleapis.com/youtube/v3/playlistItems?key=${process.env.YOUTUBE_API_KEY}&playlistId=${uploadsPlaylistId}&part=snippet&maxResults=5&order=date`,
    );

    if (!videoIdsResponse.ok) {
      throw new ConvexError("Failed to fetch creator videos");
    }

    const videoIdsData = await videoIdsResponse.json();

    console.log(
      "Video IDs",
      videoIdsData.items.map(
        (item: { snippet: { resourceId: { videoId: string } } }) =>
          item.snippet.resourceId.videoId,
      ),
    );

    await ctx.scheduler.runAfter(
      0,
      internal.exp__creatorInsights.exp__processCreatorVideoYT,
      {
        videoIds: videoIdsData.items.map(
          (item: { snippet: { resourceId: { videoId: string } } }) =>
            item.snippet.resourceId.videoId,
        ),
        creatorId: profileId,
      },
    );

    return profileId;
  },
});

export const exp__createUpdateCreatorProfile = internalMutation({
  args: {
    creatorId: v.optional(v.id("exp__creatorProfile")),
    data: v.object({
      creatorId: v.optional(v.id("creators")),
      handle: v.string(),
      platform: v.string(),
      name: v.string(),
      bio: v.string(),
      followers: v.number(),
      videos: v.number(),
      image: v.optional(v.union(v.string(), v.id("_storage"))),
      contentNiche: v.optional(v.array(v.string())),
      topContentTopics: v.optional(v.array(v.string())),
      contentStyle: v.optional(v.string()),
      audienceAnalysis: v.optional(v.string()),
    }),
  },
  handler: async (ctx, args) => {
    let id: Id<"exp__creatorProfile">;
    if (args.creatorId) {
      if (
        args.data.contentNiche &&
        args.data.topContentTopics &&
        args.data.contentStyle &&
        args.data.audienceAnalysis
      ) {
        await ctx.db.patch(args.creatorId, {
          contentNiche: args.data.contentNiche,
          topContentTopics: args.data.topContentTopics,
          contentStyle: args.data.contentStyle,
          audienceAnalysis: args.data.audienceAnalysis,
        });
      } else {
        return args.creatorId;
      }
      id = args.creatorId;
    } else {
      id = await ctx.db.insert("exp__creatorProfile", {
        ...args.data,
      });
    }

    return id;
  },
});

export const exp__processCreatorVideoYT = internalAction({
  args: {
    videoIds: v.array(v.string()),
    creatorId: v.id("exp__creatorProfile"),
  },
  handler: async (ctx, args) => {
    if (!process.env.SUPADATA_API_KEY) {
      throw new ConvexError("SUPADATA_API_KEY is not set");
    }

    const videosResponse = await fetch(
      `https://www.googleapis.com/youtube/v3/videos?key=${process.env.YOUTUBE_API_KEY}&id=${args.videoIds.join(",")}&part=snippet,statistics,contentDetails`,
    );

    if (!videosResponse.ok) {
      throw new ConvexError("Failed to fetch creator videos");
    }

    console.log("Videos Response", videosResponse);
    const videosData = await videosResponse.json();

    for (const videoId of args.videoIds) {
      console.log("Processing video", videoId);
      const commentsResponse = await fetch(
        `https://www.googleapis.com/youtube/v3/commentThreads?key=${process.env.YOUTUBE_API_KEY}&videoId=${videoId}&part=snippet,id&maxResults=100`,
      );

      if (!commentsResponse.ok) {
        throw new ConvexError("Failed to fetch comments");
      }

      const commentsData = await commentsResponse.json();

      console.log("Comments Data", commentsData);

      const videoData = videosData.items.find(
        (video: { id: string }) => video.id === videoId,
      );

      let transcript: string | undefined = undefined;

      try {
        const transcriptResponse = await fetch(
          `https://api.supadata.ai/v1/youtube/transcript?videoId=${videoId}`,
          {
            headers: {
              "Content-Type": "application/json",
              "x-api-key": process.env.SUPADATA_API_KEY,
            },
          },
        );

        if (!transcriptResponse.ok) {
          throw new ConvexError("Failed to fetch transcript");
        }

        const transcriptData = await transcriptResponse.json();

        transcript = transcriptData.content
          .map((item: { text: string }) => item.text)
          .join(" ");
      } catch (error) {
        console.error("Error fetching transcript", error);
      }

      console.log("Transcript", transcript);

      const video = {
        videoUrl: `https://www.youtube.com/watch?v=${videoId}`,
        title: videoData.snippet.title,
        views: parseInt(videoData.statistics.viewCount),
        likes: parseInt(videoData.statistics.likeCount),
        commentCount: parseInt(videoData.statistics.commentCount),
        comments: commentsData.items.map(
          (item: {
            snippet: {
              topLevelComment: {
                snippet: {
                  textDisplay: string;
                  authorDisplayName: string;
                };
              };
            };
          }) => ({
            commentUsername:
              item.snippet.topLevelComment.snippet.authorDisplayName,
            commentText: item.snippet.topLevelComment.snippet.textDisplay,
          }),
        ),
        platform: "youtube",
        transcript,
      };

      await ctx.runMutation(
        internal.exp__creatorInsights.exp__createUpdateCreatorVideo,
        {
          creatorId: args.creatorId,
          data: video,
        },
      );
    }

    await ctx.runAction(internal.generate.exp__generateCreatorInsights, {
      creatorId: args.creatorId,
    });
  },
});

export const exp__createUpdateCreatorVideo = internalMutation({
  args: {
    videoId: v.optional(v.id("exp__creatorVideos")),
    creatorId: v.optional(v.id("exp__creatorProfile")),
    data: v.object({
      videoUrl: v.string(),
      title: v.string(),
      views: v.number(),
      likes: v.number(),
      commentCount: v.number(),
      comments: v.array(
        v.object({
          commentUsername: v.string(),
          commentText: v.string(),
        }),
      ),
      platform: v.string(),
      transcript: v.optional(v.string()),
    }),
  },
  handler: async (ctx, args) => {
    if (!args.creatorId) {
      throw new ConvexError("Creator ID is required");
    }

    if (args.videoId) {
      await ctx.db.patch(args.videoId, {
        creatorId: args.creatorId,
        ...args.data,
      });
    } else {
      await ctx.db.insert("exp__creatorVideos", {
        creatorId: args.creatorId,
        ...args.data,
      });
    }
  },
});

export const exp__getCreatorVideo = internalQuery({
  args: {
    videoId: v.string(),
  },
  handler: async (ctx, args) => {
    const video = await ctx.db
      .query("exp__creatorVideos")
      .withIndex("byVideoId", (q) => q.eq("videoUrl", args.videoId))
      .unique();

    if (!video) {
      return false;
    }

    return video;
  },
});

export const exp__getAllCreatorVideos = internalQuery({
  args: {
    creatorId: v.id("exp__creatorProfile"),
  },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("exp__creatorVideos")
      .withIndex("byCreatorId", (q) => q.eq("creatorId", args.creatorId))
      .collect();
  },
});

export const exp__getTopCreatorVideos = query({
  args: {
    creatorId: v.id("exp__creatorProfile"),
    platform: v.optional(v.string()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const limit = args.limit || 5;

    const videos = await ctx.db
      .query("exp__creatorVideos")
      .withIndex("byCreatorId", (q) => q.eq("creatorId", args.creatorId))
      .collect();

    // Filter by platform if specified
    const filteredVideos = args.platform
      ? videos.filter((video) => video.platform === args.platform)
      : videos;

    // Sort by views (descending) and take top N
    return filteredVideos
      .sort((a: any, b: any) => (b.views || 0) - (a.views || 0))
      .slice(0, limit);
  },
});

export const exp__getCreatorProfile = query({
  args: {
    handle: v.optional(v.string()),
    platform: v.optional(v.string()),
    creatorId: v.optional(v.id("exp__creatorProfile")),
  },
  handler: async (ctx, args) => {
    if (args.creatorId) {
      return await ctx.db.get(args.creatorId);
    }

    if (!args.handle || !args.platform) {
      throw new ConvexError("Both handle and platform are required");
    }

    const handle = args.handle.startsWith("@")
      ? args.handle.slice(1)
      : args.handle;

    const profile = await ctx.db
      .query("exp__creatorProfile")
      .withIndex("byHandleAndPlatform", (q) =>
        q
          .eq("handle", handle as string)
          .eq("platform", args.platform as string),
      )
      .order("desc")
      .unique();

    return profile;
  },
});

export const exp__getCreatorProfileImageUrl = query({
  args: {
    storageId: v.id("_storage"),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);

    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    if (isValidStorageId(args.storageId)) {
      return await ctx.storage.getUrl(args.storageId);
    }

    return null;
  },
});

export const exp__generateScript = action({
  args: {
    creatorId: v.id("exp__creatorProfile"),
    sectionType: v.union(
      v.literal("hook"),
      v.literal("intro"),
      v.literal("main"),
      v.literal("cta"),
      v.literal("problem"),
      v.literal("solution"),
      v.literal("proof"),
      v.literal("transition"),
      v.literal("conclusion"),
    ),
    selectedHook: v.optional(
      v.object({
        text: v.string(),
        category: v.string(),
        reasoning: v.string(),
        potentialPaths: v.optional(v.array(v.string())),
      }),
    ),
    previousSections: v.optional(
      v.array(
        v.object({
          type: v.string(),
          content: v.string(),
        }),
      ),
    ),
    videoFormat: v.optional(
      v.union(v.literal("shorts"), v.literal("long-form")),
    ),
  },
  handler: async (
    ctx,
    args,
  ): Promise<{
    content: string;
    variations: string[];
  }> => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("User not authenticated");
    }

    const creatorProfile = await ctx.runQuery(
      api.exp__creatorInsights.exp__getCreatorProfile,
      {
        creatorId: args.creatorId,
      },
    );

    if (!creatorProfile) {
      throw new ConvexError("Creator profile not found");
    }

    // Get creator's video transcripts for voice analysis
    const creatorVideos = await ctx.runQuery(
      internal.exp__creatorInsights.exp__getAllCreatorVideos,
      {
        creatorId: args.creatorId,
      },
    );

    const transcripts = creatorVideos
      .filter((video: any) => video.transcript && video.transcript.length > 100)
      .map((video: any) => ({
        title: video.title,
        transcript: video.transcript,
      }))
      .slice(0, 3); // Use up to 3 most recent videos

    const isShorts = args.videoFormat === "shorts";
    const formatContext = isShorts
      ? "This is for a YouTube Short (15-60 seconds). Prioritize completeness and value delivery over brevity - if the content needs more time to be complete and actionable, that's better than leaving viewers with incomplete information. The goal is to create a full, usable piece of content that delivers on its promise."
      : "This is for a long-form video (5+ minutes), so you can be detailed and thorough.";

    const sectionPrompts = {
      hook: `Generate a compelling hook for a video script. This should grab attention immediately and make viewers want to keep watching. ${isShorts ? "Keep it punchy and under 3 seconds of speaking time, but ensure it clearly sets up the value proposition." : "Make it engaging and clearly establish what viewers will gain."}`,
      intro: `Generate an engaging introduction that follows the hook. This should welcome viewers, introduce the topic, and set clear expectations for what's coming. ${isShorts ? "Be brief but ensure viewers understand exactly what they'll learn or gain." : "Build rapport and clearly outline what viewers will learn."}`,
      problem: `Generate a problem setup section that ${isShorts ? "clearly establishes the specific issue, pain point, or question that needs solving. Make it relatable and urgent so viewers understand why they need the solution." : "thoroughly establishes the problem context, why it matters, and who it affects"}.`,
      solution: `Generate a solution section that provides a COMPLETE, actionable answer. This is the core value section - it must fully deliver on the promise made in the hook. ${isShorts ? "Include all necessary steps, tools, or information needed for someone to actually implement this solution. Don't leave gaps or assume prior knowledge. If it's a tutorial, include the actual process. If it's a tip, make it immediately actionable." : "Provide a comprehensive solution with multiple approaches, detailed steps, and clear implementation guidance."} The viewer should be able to take action immediately after this section.`,
      main: `Generate the main content section that delivers on the promise made in the hook and intro. This should be informative, engaging, and provide complete value. ${isShorts ? "Focus on one key concept but explain it thoroughly with all necessary details, examples, and actionable steps. Don't summarize - actually teach or demonstrate the full concept." : "Dive deep into the topic with examples, explanations, and actionable insights."} This section should leave no important questions unanswered.`,
      proof: `Generate a proof/examples section that ${isShorts ? "provides concrete evidence, real examples, or demonstrations that validate the solution. Include specific results, numbers, or case studies that build credibility." : "provides detailed evidence, case studies, examples, or demonstrations to support the main content"}.`,
      transition: `Generate a transition section that ${isShorts ? "smoothly connects to the conclusion while reinforcing the key value delivered and preparing viewers for the next steps." : "smoothly connects the main content to the conclusion and next steps, summarizing key points"}.`,
      conclusion: `Generate a conclusion section that ${isShorts ? "reinforces the complete value provided, summarizes the key takeaway, and ensures viewers feel they received exactly what was promised in the hook." : "summarizes the main points, reinforces the value provided, and gives clear next steps"}.`,
      cta: `Generate a strong call-to-action that encourages engagement and builds community. ${isShorts ? "Be direct and specific about what action you want viewers to take, and connect it to the value they just received." : "Include multiple engagement requests and community building elements."} Make it feel natural and valuable, not pushy.`,
    };

    const contextualInfo = args.previousSections?.length
      ? `\n\nPrevious sections for context:\n${args.previousSections.map((s) => `${s.type}: ${s.content}`).join("\n")}`
      : "";

    const hookContext = args.selectedHook
      ? `\n\nSelected Hook: "${args.selectedHook.text}"\nHook Category: ${args.selectedHook.category}\nHook Reasoning: ${args.selectedHook.reasoning}`
      : "";

    const transcriptContext =
      transcripts.length > 0
        ? `\n\nCreator's Speaking Style (from recent videos):\n${transcripts.map((t: any) => `"${t.title}": ${t.transcript}`).join("\n\n")}`
        : "";

    const prompt = `You are an expert script writer specializing in ${creatorProfile.contentNiche?.join(", ")} content.

Creator Profile:
- Name: ${creatorProfile.name}
- Content Style: ${creatorProfile.contentStyle}
- Top Topics: ${creatorProfile.topContentTopics?.join(", ")}
- Audience: ${creatorProfile.audienceAnalysis}

${formatContext}

CRITICAL: You must write in ${creatorProfile.name}'s exact voice and speaking style. Study their transcripts below to understand:
- Their vocabulary choices and phrases they commonly use
- How they structure sentences and thoughts
- Their tone (casual/formal, energetic/calm, etc.)
- Specific words, expressions, or catchphrases they use
- How they address their audience
- Their pacing and rhythm of speech
- Any unique speaking patterns or mannerisms

${transcriptContext}

Task: ${sectionPrompts[args.sectionType]}

${hookContext}${contextualInfo}

Generate 4 different variations of this ${args.sectionType} section. Each should:
1. Sound EXACTLY like ${creatorProfile.name} wrote and would speak it
2. Use their specific vocabulary, phrases, and speaking patterns from the transcripts
3. Match their tone, energy level, and way of addressing the audience
4. Flow naturally with any previous sections
5. Be engaging and authentic to their voice
6. Prioritize completeness and value delivery - ensure the section fully accomplishes its purpose regardless of length
7. Include their typical expressions, transitions, or catchphrases if they have any

CRITICAL FOR SHORTS: Even though this is short-form content, each section must be complete and deliver real value. Don't sacrifice completeness for brevity.

IMPORTANT: This should sound like ${creatorProfile.name} speaking directly to their audience, not like a generic script. Pay close attention to how they naturally speak in the transcripts provided.

COMPLETENESS REQUIREMENT: The generated content must be a complete, usable piece that fully delivers on its promise. If someone follows this script, they should get exactly what was promised in the hook - no gaps, no "figure it out yourself" moments, no incomplete explanations. Quality and completeness are more important than fitting arbitrary time constraints.

Return the variations in order of quality (best first).`;

    const ai = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY || "",
    });

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: createUserContent([prompt]),
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: "object",
          properties: {
            variations: {
              type: "array",
              description:
                "4 variations of the script section, ordered by quality",
              items: { type: "string" },
              minItems: 4,
              maxItems: 4,
            },
          },
          required: ["variations"],
        },
      },
    });

    try {
      const content = response.text;
      if (typeof content !== "string") {
        throw new Error("Response content is not a string");
      }

      const result = JSON.parse(content) as { variations: string[] };

      return {
        content: result.variations[0], // Use the best variation as default
        variations: result.variations,
      };
    } catch (error) {
      console.error("Failed to parse script generation response:", error);
      console.error("Raw content:", response.text);
      throw new ConvexError("Failed to parse AI response. Please try again.");
    }
  },
});

// Mutation to like a hook
export const exp__likeHook = mutation({
  args: {
    creatorId: v.id("exp__creatorProfile"),
    hookText: v.string(),
    hookCategory: v.string(),
    hookReasoning: v.string(),
    potentialPaths: v.optional(v.array(v.string())),
    hookTopic: v.optional(v.string()),
    originalDirection: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    // Check if this hook is already liked by this creator
    const existingLike = await ctx.db
      .query("exp__likedHooks")
      .withIndex("byCreatorId", (q) => q.eq("creatorId", args.creatorId))
      .filter((q) => q.eq(q.field("hookText"), args.hookText))
      .unique();

    if (existingLike) {
      // Already liked, return the existing ID
      return existingLike._id;
    }

    // Create new liked hook
    const hookId = await ctx.db.insert("exp__likedHooks", {
      creatorId: args.creatorId,
      hookText: args.hookText,
      hookCategory: args.hookCategory,
      hookReasoning: args.hookReasoning,
      potentialPaths: args.potentialPaths,
      hookTopic: args.hookTopic,
      originalDirection: args.originalDirection,
      likedAt: Date.now(),
    });

    // Auto-generate script for the liked hook
    ctx.scheduler.runAfter(0, internal.generate.exp__autoGenerateHookScript, {
      hookId: hookId,
      creatorId: args.creatorId,
      hookText: args.hookText,
    });

    return hookId;
  },
});

// Mutation to unlike a hook
export const exp__unlikeHook = mutation({
  args: {
    creatorId: v.id("exp__creatorProfile"),
    hookText: v.string(),
  },
  handler: async (ctx, args) => {
    const likedHook = await ctx.db
      .query("exp__likedHooks")
      .withIndex("byCreatorId", (q) => q.eq("creatorId", args.creatorId))
      .filter((q) => q.eq(q.field("hookText"), args.hookText))
      .unique();

    if (likedHook) {
      await ctx.db.delete(likedHook._id);
      return true;
    }
    return false;
  },
});

// Query to get liked hooks for a creator
export const exp__getLikedHooks = query({
  args: {
    creatorId: v.id("exp__creatorProfile"),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const limit = args.limit || 50;
    return await ctx.db
      .query("exp__likedHooks")
      .withIndex("byCreatorAndLikedAt", (q) =>
        q.eq("creatorId", args.creatorId),
      )
      .order("desc")
      .take(limit);
  },
});

// Query to check if a specific hook is liked
export const exp__isHookLiked = query({
  args: {
    creatorId: v.id("exp__creatorProfile"),
    hookText: v.string(),
  },
  handler: async (ctx, args) => {
    const likedHook = await ctx.db
      .query("exp__likedHooks")
      .withIndex("byCreatorId", (q) => q.eq("creatorId", args.creatorId))
      .filter((q) => q.eq(q.field("hookText"), args.hookText))
      .unique();

    return !!likedHook;
  },
});

// Mutation to update the text of a liked hook
export const exp__updateLikedHookText = mutation({
  args: {
    creatorId: v.id("exp__creatorProfile"),
    originalHookText: v.string(),
    newHookText: v.string(),
  },
  handler: async (ctx, args) => {
    const likedHook = await ctx.db
      .query("exp__likedHooks")
      .withIndex("byCreatorId", (q) => q.eq("creatorId", args.creatorId))
      .filter((q) => q.eq(q.field("hookText"), args.originalHookText))
      .unique();

    if (likedHook) {
      await ctx.db.patch(likedHook._id, {
        hookText: args.newHookText,
      });
      return true;
    }
    return false;
  },
});

// Query to get filmed hooks for a creator
export const exp__getFilmedHooks = query({
  args: {
    creatorId: v.id("exp__creatorProfile"),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const limit = args.limit || 50;
    return await ctx.db
      .query("exp__likedHooks")
      .withIndex("byCreatorAndFilmed", (q) =>
        q.eq("creatorId", args.creatorId).eq("isFilmed", true),
      )
      .order("desc")
      .take(limit);
  },
});

// Helper function to get Instagram profile data using Graph API
const getInstagramProfileData = async (
  // eslint-disable-next-line @typescript-eslint/ban-types
  ctx: { runQuery: Function },
  handle: string,
  creatorId: Id<"creators"> | undefined,
): Promise<{
  name: string;
  bio: string;
  followers: number;
  videos: number;
  image?: string;
} | null> => {
  if (!creatorId) {
    return null; // No creator linked, can't get auth tokens
  }

  try {
    const creatorAuthTokens = await ctx.runQuery(
      internal.creators.getCreatorAuthTokens,
      { creatorId: creatorId },
    );

    if (!creatorAuthTokens?.instagram?.length) {
      return null; // No Instagram auth tokens
    }

    // Find the matching Instagram account
    const matchingAccount = creatorAuthTokens.instagram.find(
      (account: { handle: string; accessToken: string }) =>
        account.handle === handle,
    );

    if (!matchingAccount) {
      return null; // No matching account found
    }

    // Get comprehensive profile data from Instagram Graph API
    const response = await fetch(
      `https://graph.instagram.com/me?fields=username,name,biography,followers_count,media_count,profile_picture_url&access_token=${matchingAccount.accessToken}`,
    );

    if (!response.ok) {
      console.warn(
        "Failed to get Instagram profile data:",
        response.statusText,
      );
      return null;
    }

    const data = await response.json();

    return {
      name: data.name || data.username || handle,
      bio: data.biography || "",
      followers: data.followers_count || 0,
      videos: data.media_count || 0,
      image: data.profile_picture_url || "",
    };
  } catch (error) {
    console.warn("Could not get Instagram profile data:", error);
    return null;
  }
};

export const exp__processCreatorProfileInstagram = action({
  args: {
    handle: v.string(),
  },
  handler: async (
    ctx,
    args,
  ): Promise<Id<"exp__creatorProfile"> | undefined> => {
    // Get the current user and their creator profile
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("User not authenticated");
    }

    // Rate limiting: 20 profile creations per hour per user
    try {
      await rateLimiter.limit(ctx, "processCreatorProfile", {
        key: userId,
        throws: true,
      });
    } catch (error) {
      if (error instanceof ConvexError && error.data?.kind === "RateLimited") {
        const retryAfter = new Date(Date.now() + error.data.retryAfter);
        throw new ConvexError(
          `You've reached your limit of 20 profile creations per hour. Please try again after ${retryAfter.toLocaleTimeString()}.`,
        );
      }
      throw error;
    }

    const user = await ctx.runQuery(api.app.getCurrentUser, {});
    const creatorId = user?.creator?._id;

    const existingProfile = await ctx.runQuery(
      api.exp__creatorInsights.exp__getCreatorProfile,
      {
        handle: args.handle,
        platform: "instagram",
      },
    );

    if (existingProfile) {
      console.log("Profile already exists, returning id", args.handle);
      return existingProfile._id;
    }

    // 1. Get comprehensive profile data from Instagram Graph API first
    const instagramProfileData = await getInstagramProfileData(
      ctx,
      args.handle,
      creatorId,
    );

    // 2. Get creator profile videos using Apify as fallback for video data
    const instagramVideos = await ctx.runAction(
      internal.socials.retrieveInstagramProfileVideos,
      {
        handle: args.handle,
      },
    );

    if (!instagramVideos || instagramVideos.length === 0) {
      throw new ConvexError("No Instagram videos found for this creator");
    }

    // Extract basic profile info, prioritizing Graph API data over Apify data
    const firstVideo = instagramVideos[0];

    // Download and store the profile image
    let imageStorageId: Id<"_storage"> | null = null;
    const imageUrl =
      instagramProfileData?.image ||
      firstVideo.latestComments?.[0]?.ownerProfilePicUrl ||
      "";
    if (imageUrl) {
      console.log(
        `Downloading profile image for ${args.handle} from: ${imageUrl}`,
      );
      imageStorageId = await ctx.runAction(
        internal.exp__creatorInsights.exp__downloadAndStoreImage,
        {
          imageUrl: imageUrl,
          filename: `${args.handle}-profile.jpg`,
        },
      );
      console.log(`Image storage result for ${args.handle}:`, imageStorageId);
    }
    const profileData = {
      creatorId: creatorId,
      handle: args.handle,
      platform: "instagram",
      name:
        instagramProfileData?.name ||
        firstVideo.ownerFullName ||
        firstVideo.ownerUsername ||
        args.handle,
      image: imageStorageId || imageUrl, // Use storage ID if available, fallback to URL
      bio: instagramProfileData?.bio || firstVideo.caption || "",
      followers: instagramProfileData?.followers || 0,
      videos: instagramProfileData?.videos || instagramVideos.length,
    };

    console.log("Instagram profile data:", profileData);

    const profileId = await ctx.runMutation(
      internal.exp__creatorInsights.exp__createUpdateCreatorProfile,
      {
        data: profileData,
      },
    );

    if (!profileId) {
      throw new ConvexError("Failed to create creator profile");
    }

    // 3. Process videos (limit to first 5 for performance)
    const videosToProcess = instagramVideos.slice(0, 5);

    await ctx.scheduler.runAfter(
      0,
      internal.exp__creatorInsights.exp__processCreatorVideosInstagram,
      {
        videos: videosToProcess,
        creatorId: profileId,
      },
    );

    return profileId;
  },
});

export const exp__processCreatorVideosInstagram = internalAction({
  args: {
    videos: v.array(v.any()), // Instagram video objects
    creatorId: v.id("exp__creatorProfile"),
  },
  handler: async (ctx, args) => {
    const ai = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY || "",
    });

    // Get the creator profile to extract handle
    const creatorProfile = await ctx.runQuery(
      api.exp__creatorInsights.exp__getCreatorProfile,
      { creatorId: args.creatorId },
    );

    if (!creatorProfile) {
      throw new ConvexError("Creator profile not found");
    }

    for (const video of args.videos) {
      try {
        console.log("Processing Instagram video", video.videoUrl);

        // Download the video directly using headers for better compatibility
        const headers = {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36",
          Accept: "video/*, */*",
          "Accept-Language": "en-US,en;q=0.9",
          Connection: "keep-alive",
        };

        const response = await fetch(video.videoUrl, { headers });
        if (!response.ok) {
          console.warn(
            `Failed to download video: ${response.status} ${response.statusText}`,
            video.videoUrl,
          );
          continue;
        }

        // Get the content type to determine proper MIME type
        const rawContentType = response.headers.get("content-type");
        let cleanContentType = "video/mp4"; // default safe content type

        // Clean and validate the content type
        if (rawContentType) {
          // Remove any invalid characters and normalize
          const normalizedContentType = rawContentType
            .toLowerCase()
            .trim()
            .split(";")[0];

          if (
            normalizedContentType.includes("video/mp4") ||
            normalizedContentType.includes("mp4")
          ) {
            cleanContentType = "video/mp4";
          } else if (
            normalizedContentType.includes("video/quicktime") ||
            normalizedContentType.includes("mov")
          ) {
            cleanContentType = "video/quicktime";
          } else if (
            normalizedContentType.includes("video/x-msvideo") ||
            normalizedContentType.includes("avi")
          ) {
            cleanContentType = "video/x-msvideo";
          } else if (
            normalizedContentType.includes("video/x-matroska") ||
            normalizedContentType.includes("mkv")
          ) {
            cleanContentType = "video/x-matroska";
          } else if (
            normalizedContentType.includes("video/webm") ||
            normalizedContentType.includes("webm")
          ) {
            cleanContentType = "video/webm";
          }
        } else {
          // Try to infer from URL if no content type
          const urlLower = video.videoUrl.toLowerCase();
          if (urlLower.includes(".mov")) {
            cleanContentType = "video/quicktime";
          } else if (urlLower.includes(".avi")) {
            cleanContentType = "video/x-msvideo";
          } else if (urlLower.includes(".mkv")) {
            cleanContentType = "video/x-matroska";
          } else if (urlLower.includes(".webm")) {
            cleanContentType = "video/webm";
          }
        }

        const videoBuffer = await response.arrayBuffer();
        const videoBlob = new Blob([videoBuffer], { type: cleanContentType });

        // Upload to Gemini
        const uploadedFile = await ai.files.upload({
          file: videoBlob,
          config: { mimeType: cleanContentType },
        });

        if (!uploadedFile.uri || !uploadedFile.mimeType || !uploadedFile.name) {
          console.warn("Failed to upload video to Gemini:", video.videoUrl);
          continue;
        }

        // Wait for file processing
        let fileStatus = uploadedFile;
        let attempts = 0;
        const maxAttempts = 30;

        while (fileStatus.state !== "ACTIVE" && attempts < maxAttempts) {
          await new Promise((resolve) => setTimeout(resolve, 1000));
          fileStatus = await ai.files.get({ name: uploadedFile.name });
          attempts++;

          if (fileStatus.state === "FAILED") {
            console.warn("File processing failed for:", video.videoUrl);
            break;
          }
        }

        if (fileStatus.state !== "ACTIVE") {
          console.warn("File processing timed out for:", video.videoUrl);
          continue;
        }

        // Generate transcript using Gemini with structured output
        const transcriptResponse = await ai.models.generateContent({
          model: "gemini-2.5-flash",
          contents: createUserContent([
            createPartFromUri(uploadedFile.uri, uploadedFile.mimeType),
            `Analyze this Instagram video and provide a clean, structured transcript. Focus on the key content elements that matter for understanding the creator's style and message.

Extract and format as follows:
1. SPOKEN_CONTENT: All narration, voiceover, or spoken words (clean, no filler words unless meaningful)
2. VISUAL_CONTEXT: Brief description of main visual elements that support the content
3. KEY_MOMENTS: Important transitions or emphasis points

Keep it concise and focused on content that helps understand the creator's messaging style, topics, and audience engagement approach.`,
          ]),
          config: {
            responseMimeType: "application/json",
            responseSchema: {
              type: "object",
              properties: {
                spoken_content: {
                  type: "string",
                  description:
                    "Clean transcript of all spoken words and narration",
                },
                visual_context: {
                  type: "string",
                  description: "Brief description of main visual elements",
                },
                key_moments: {
                  type: "array",
                  items: { type: "string" },
                  description: "Important transitions or emphasis points",
                },
              },
              required: ["spoken_content", "visual_context", "key_moments"],
            },
          },
        });

        let transcript = "";
        try {
          const transcriptData = JSON.parse(transcriptResponse.text || "{}");

          // Format the structured transcript into a clean readable format
          const parts = [];

          if (transcriptData.spoken_content) {
            parts.push(`NARRATION: ${transcriptData.spoken_content}`);
          }

          if (transcriptData.visual_context) {
            parts.push(`VISUALS: ${transcriptData.visual_context}`);
          }

          if (
            transcriptData.key_moments &&
            transcriptData.key_moments.length > 0
          ) {
            parts.push(
              `KEY MOMENTS: ${transcriptData.key_moments.join(" | ")}`,
            );
          }

          transcript = parts.join("\n\n");
        } catch (error) {
          console.warn(
            "Failed to parse structured transcript, using raw response",
          );
          transcript = transcriptResponse.text || "";
        }

        // Process comments to match expected format
        const comments =
          video.latestComments?.map(
            (comment: { ownerUsername?: string; text?: string }) => ({
              commentUsername: comment.ownerUsername || "Unknown",
              commentText: comment.text || "",
            }),
          ) || [];

        // Try to get Instagram insights if available
        const videoViews = video.videoPlayCount || 0;
        const videoLikes = video.likesCount || 0;

        const videoData = {
          videoUrl: video.url,
          title: video.caption || "No Title",
          views: videoViews,
          likes: videoLikes,
          commentCount: video.commentsCount || 0,
          comments,
          platform: "instagram",
          transcript,
        };

        await ctx.runMutation(
          internal.exp__creatorInsights.exp__createUpdateCreatorVideo,
          {
            creatorId: args.creatorId,
            data: videoData,
          },
        );

        // Clean up uploaded file
        try {
          await ai.files.delete({ name: uploadedFile.name });
        } catch (error) {
          console.warn("Failed to delete uploaded file:", error);
        }
      } catch (error) {
        console.error(
          "Error processing Instagram video:",
          video.videoUrl,
          error,
        );
        continue;
      }
    }

    // Generate creator insights after processing videos
    await ctx.runAction(internal.generate.exp__generateCreatorInsights, {
      creatorId: args.creatorId,
    });
  },
});

export const exp__processCreatorProfileTikTok = action({
  args: {
    handle: v.string(),
  },
  handler: async (
    ctx,
    args,
  ): Promise<Id<"exp__creatorProfile"> | undefined> => {
    // Get the current user and their creator profile
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("User not authenticated");
    }

    // Rate limiting: 20 profile creations per hour per user
    try {
      await rateLimiter.limit(ctx, "processCreatorProfile", {
        key: userId,
        throws: true,
      });
    } catch (error) {
      if (error instanceof ConvexError && error.data?.kind === "RateLimited") {
        const retryAfter = new Date(Date.now() + error.data.retryAfter);
        throw new ConvexError(
          `You've reached your limit of 20 profile creations per hour. Please try again after ${retryAfter.toLocaleTimeString()}.`,
        );
      }
      throw error;
    }

    const user = await ctx.runQuery(api.app.getCurrentUser, {});
    const creatorId = user?.creator?._id;

    const existingProfile = await ctx.runQuery(
      api.exp__creatorInsights.exp__getCreatorProfile,
      {
        handle: args.handle,
        platform: "tiktok",
      },
    );

    if (existingProfile) {
      console.log("Profile already exists, returning id", args.handle);
      return existingProfile._id;
    }

    // 1. Get creator profile videos using Apify
    const tiktokVideos = await ctx.runAction(
      api.socials.retrieveTTProfileVideos,
      {
        handle: args.handle,
      },
    );

    console.log("TikTok videos", tiktokVideos);

    if (!tiktokVideos || tiktokVideos.length === 0) {
      throw new ConvexError("No TikTok videos found for this creator");
    }

    // Download and store the profile image
    let imageStorageId: Id<"_storage"> | null = null;
    const firstVideo = tiktokVideos[0];
    const imageUrl = firstVideo.authorMeta.avatar || "";
    if (imageUrl) {
      console.log(
        `Downloading profile image for ${args.handle} from: ${imageUrl}`,
      );
      imageStorageId = await ctx.runAction(
        internal.exp__creatorInsights.exp__downloadAndStoreImage,
        {
          imageUrl: imageUrl,
          filename: `${args.handle}-profile.jpg`,
        },
      );
      console.log(`Image storage result for ${args.handle}:`, imageStorageId);
    }

    // Extract basic profile info from the first video
    const profileData = {
      creatorId: creatorId,
      handle: args.handle,
      platform: "tiktok",
      name: firstVideo.authorMeta.name || firstVideo.authorMeta.nickName,
      image: imageStorageId || imageUrl, // Use storage ID if available, fallback to URL
      bio: firstVideo.authorMeta.signature || "",
      followers: firstVideo.authorMeta.fans || 0,
      videos: firstVideo.authorMeta.video || tiktokVideos.length,
    };

    const profileId = await ctx.runMutation(
      internal.exp__creatorInsights.exp__createUpdateCreatorProfile,
      {
        data: profileData,
      },
    );

    if (!profileId) {
      throw new ConvexError("Failed to create creator profile");
    }

    // 2. Process videos (limit to first 5 for performance)
    const videosToProcess = tiktokVideos.slice(0, 5);

    await ctx.scheduler.runAfter(
      0,
      internal.exp__creatorInsights.exp__processCreatorVideosTikTok,
      {
        videos: videosToProcess,
        creatorId: profileId,
      },
    );

    return profileId;
  },
});

// Mutation to save/update script content for a liked hook
export const exp__saveHookScript = mutation({
  args: {
    creatorId: v.id("exp__creatorProfile"),
    hookText: v.string(),
    scriptContent: v.string(),
  },
  handler: async (ctx, args) => {
    const likedHook = await ctx.db
      .query("exp__likedHooks")
      .withIndex("byCreatorId", (q) => q.eq("creatorId", args.creatorId))
      .filter((q) => q.eq(q.field("hookText"), args.hookText))
      .unique();

    if (likedHook) {
      await ctx.db.patch(likedHook._id, {
        scriptContent: args.scriptContent,
      });
      return true;
    }
    return false;
  },
});

// Mutation to add video URL to a hook and mark as posted
export const exp__addVideoUrlToHook = mutation({
  args: {
    creatorId: v.id("exp__creatorProfile"),
    hookText: v.string(),
    videoUrl: v.string(),
  },
  handler: async (ctx, args) => {
    const likedHook = await ctx.db
      .query("exp__likedHooks")
      .withIndex("byCreatorId", (q) => q.eq("creatorId", args.creatorId))
      .filter((q) => q.eq(q.field("hookText"), args.hookText))
      .unique();

    if (likedHook) {
      await ctx.db.patch(likedHook._id, {
        videoUrl: args.videoUrl,
        isPosted: true,
        postedAt: Date.now(),
        // Keep filmed status if it was already filmed
        isFilmed: likedHook.isFilmed || true,
        filmedAt: likedHook.filmedAt || Date.now(),
      });
      return likedHook._id;
    }
    return null;
  },
});

// Mutation to mark a hook as filmed (without video URL)
export const exp__markHookAsFilmed = mutation({
  args: {
    creatorId: v.id("exp__creatorProfile"),
    hookText: v.string(),
  },
  handler: async (ctx, args) => {
    const likedHook = await ctx.db
      .query("exp__likedHooks")
      .withIndex("byCreatorId", (q) => q.eq("creatorId", args.creatorId))
      .filter((q) => q.eq(q.field("hookText"), args.hookText))
      .unique();

    if (likedHook) {
      await ctx.db.patch(likedHook._id, {
        isFilmed: true,
        filmedAt: Date.now(),
      });
      return likedHook._id;
    }
    return null;
  },
});

// Mutation to unmark a hook as filmed
export const exp__unmarkHookAsFilmed = mutation({
  args: {
    creatorId: v.id("exp__creatorProfile"),
    hookText: v.string(),
  },
  handler: async (ctx, args) => {
    const likedHook = await ctx.db
      .query("exp__likedHooks")
      .withIndex("byCreatorId", (q) => q.eq("creatorId", args.creatorId))
      .filter((q) => q.eq(q.field("hookText"), args.hookText))
      .unique();

    if (likedHook) {
      await ctx.db.patch(likedHook._id, {
        isFilmed: false,
        filmedAt: undefined,
      });
      return likedHook._id;
    }
    return null;
  },
});

// Mutation to unmark a hook as posted (move back to filmed)
export const exp__unmarkHookAsPosted = mutation({
  args: {
    creatorId: v.id("exp__creatorProfile"),
    hookText: v.string(),
  },
  handler: async (ctx, args) => {
    const likedHook = await ctx.db
      .query("exp__likedHooks")
      .withIndex("byCreatorId", (q) => q.eq("creatorId", args.creatorId))
      .filter((q) => q.eq(q.field("hookText"), args.hookText))
      .unique();

    if (likedHook) {
      await ctx.db.patch(likedHook._id, {
        isPosted: false,
        postedAt: undefined,
        videoUrl: undefined,
      });

      // Also delete the associated video analytics
      await ctx.runMutation(
        api.exp__creatorInsights.exp__deleteHookVideoAnalytics,
        {
          hookId: likedHook._id,
        },
      );

      return likedHook._id;
    }
    return null;
  },
});

// Mutation to mark a hook as posted (when video URL is added)
export const exp__markHookAsPosted = mutation({
  args: {
    creatorId: v.id("exp__creatorProfile"),
    hookText: v.string(),
    videoUrl: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const likedHook = await ctx.db
      .query("exp__likedHooks")
      .withIndex("byCreatorId", (q) => q.eq("creatorId", args.creatorId))
      .filter((q) => q.eq(q.field("hookText"), args.hookText))
      .unique();

    if (likedHook) {
      const updateData: {
        isPosted: boolean;
        postedAt: number;
        isFilmed: boolean;
        filmedAt: number;
        videoUrl?: string;
      } = {
        isPosted: true,
        postedAt: Date.now(),
        // Keep filmed status if it was already filmed
        isFilmed: likedHook.isFilmed || true,
        filmedAt: likedHook.filmedAt || Date.now(),
      };

      if (args.videoUrl) {
        updateData.videoUrl = args.videoUrl;
      }

      await ctx.db.patch(likedHook._id, updateData);
      return likedHook._id;
    }
    return null;
  },
});

// Action to fetch and store video analytics
export const exp__fetchVideoAnalytics = action({
  args: {
    hookId: v.id("exp__likedHooks"),
    videoUrl: v.string(),
  },
  handler: async (ctx, args): Promise<any> => {
    // Get the hook to find the creator
    const hook = await ctx.runQuery(
      api.exp__creatorInsights.exp__getLikedHookById,
      {
        hookId: args.hookId,
      },
    );

    if (!hook) {
      throw new ConvexError("Hook not found");
    }

    try {
      // Get the creator profile to access the actual creator ID
      const creatorProfile = await ctx.runQuery(
        api.exp__creatorInsights.exp__getCreatorProfile,
        { creatorId: hook.creatorId },
      );

      if (!creatorProfile?.creatorId) {
        throw new ConvexError(
          "Creator profile not found or has no linked creator",
        );
      }

      // Use existing socials API to get video stats
      const videoStats: any = await ctx.runAction(
        internal.socials.getVideoStats,
        {
          url: args.videoUrl,
          creatorId: creatorProfile.creatorId, // Use the actual creator ID from the profile
        },
      );

      if (videoStats) {
        // Check if analytics already exist for this hook
        const existingAnalytics = await ctx.runQuery(
          api.exp__creatorInsights.exp__getHookVideoAnalytics,
          {
            hookId: args.hookId,
          },
        );

        if (existingAnalytics) {
          // Update existing analytics
          await ctx.runMutation(
            api.exp__creatorInsights.exp__updateHookVideoAnalytics,
            {
              analyticsId: existingAnalytics._id,
              analytics: videoStats,
            },
          );
        } else {
          // Create new analytics record
          await ctx.runMutation(
            api.exp__creatorInsights.exp__createHookVideoAnalytics,
            {
              hookId: args.hookId,
              creatorId: hook.creatorId,
              videoUrl: args.videoUrl,
              analytics: videoStats,
            },
          );
        }

        return videoStats;
      }
      return null;
    } catch (error) {
      console.error("Failed to fetch video analytics:", error);
      throw new ConvexError("Failed to fetch video analytics");
    }
  },
});

// Query to get a liked hook by ID
export const exp__getLikedHookById = query({
  args: {
    hookId: v.id("exp__likedHooks"),
  },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.hookId);
  },
});

// Internal query to get hook video analytics
export const exp__getHookVideoAnalytics = query({
  args: {
    hookId: v.id("exp__likedHooks"),
  },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("exp__hookVideoAnalytics")
      .withIndex("byHookId", (q) => q.eq("hookId", args.hookId))
      .unique();
  },
});

// Internal mutation to create hook video analytics
export const exp__createHookVideoAnalytics = mutation({
  args: {
    hookId: v.id("exp__likedHooks"),
    creatorId: v.id("exp__creatorProfile"),
    videoUrl: v.string(),
    analytics: v.object({
      title: v.string(),
      postDate: v.number(),
      platform: v.string(),
      views: v.number(),
      likes: v.number(),
      shares: v.optional(v.number()),
      bookmarks: v.optional(v.number()),
      comments: v.number(),
    }),
  },
  handler: async (ctx, args) => {
    // Store current analytics in history
    const historyEntry = {
      date: Date.now(),
      views: args.analytics.views,
      likes: args.analytics.likes,
      comments: args.analytics.comments,
      shares: args.analytics.shares,
      bookmarks: args.analytics.bookmarks,
    };

    return await ctx.db.insert("exp__hookVideoAnalytics", {
      hookId: args.hookId,
      creatorId: args.creatorId,
      videoUrl: args.videoUrl,
      platform: args.analytics.platform,
      title: args.analytics.title,
      postDate: args.analytics.postDate,
      views: args.analytics.views,
      likes: args.analytics.likes,
      comments: args.analytics.comments,
      shares: args.analytics.shares,
      bookmarks: args.analytics.bookmarks,
      lastUpdated: Date.now(),
      analyticsHistory: [historyEntry],
    });
  },
});

// Internal mutation to update hook video analytics
export const exp__updateHookVideoAnalytics = mutation({
  args: {
    analyticsId: v.id("exp__hookVideoAnalytics"),
    analytics: v.object({
      title: v.string(),
      postDate: v.number(),
      platform: v.string(),
      views: v.number(),
      likes: v.number(),
      shares: v.optional(v.number()),
      bookmarks: v.optional(v.number()),
      comments: v.number(),
    }),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db.get(args.analyticsId);
    if (!existing) return;

    // Create new history entry
    const historyEntry = {
      date: Date.now(),
      views: args.analytics.views,
      likes: args.analytics.likes,
      comments: args.analytics.comments,
      shares: args.analytics.shares,
      bookmarks: args.analytics.bookmarks,
    };

    // Add to history (keep last 30 entries)
    const updatedHistory = [
      ...(existing.analyticsHistory || []),
      historyEntry,
    ].slice(-30);

    await ctx.db.patch(args.analyticsId, {
      title: args.analytics.title,
      postDate: args.analytics.postDate,
      views: args.analytics.views,
      likes: args.analytics.likes,
      comments: args.analytics.comments,
      shares: args.analytics.shares,
      bookmarks: args.analytics.bookmarks,
      lastUpdated: Date.now(),
      analyticsHistory: updatedHistory,
    });
  },
});

// Mutation to delete hook video analytics
export const exp__deleteHookVideoAnalytics = mutation({
  args: {
    hookId: v.id("exp__likedHooks"),
  },
  handler: async (ctx, args) => {
    const analytics = await ctx.db
      .query("exp__hookVideoAnalytics")
      .withIndex("byHookId", (q) => q.eq("hookId", args.hookId))
      .unique();

    if (analytics) {
      await ctx.db.delete(analytics._id);
      return true;
    }
    return false;
  },
});

export const exp__processCreatorVideosTikTok = internalAction({
  args: {
    videos: v.array(v.any()), // TikTok video objects
    creatorId: v.id("exp__creatorProfile"),
  },
  handler: async (ctx, args) => {
    const ai = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY || "",
    });

    for (const video of args.videos) {
      try {
        console.log("Processing TikTok video", video.webVideoUrl);

        // Get download URL for the video
        const downloadUrl = video.mediaUrls[0];

        // Download the video
        const response = await fetch(downloadUrl);
        if (!response.ok) {
          console.warn("Failed to download video:", video.webVideoUrl);
          continue;
        }

        const videoBuffer = await response.arrayBuffer();
        const videoBlob = new Blob([videoBuffer], { type: "video/mp4" });

        // Upload to Gemini
        const uploadedFile = await ai.files.upload({
          file: videoBlob,
          config: { mimeType: "video/mp4" },
        });

        if (!uploadedFile.uri || !uploadedFile.mimeType || !uploadedFile.name) {
          console.warn("Failed to upload video to Gemini:", video.webVideoUrl);
          continue;
        }

        // Wait for file processing
        let fileStatus = uploadedFile;
        let attempts = 0;
        const maxAttempts = 30;

        while (fileStatus.state !== "ACTIVE" && attempts < maxAttempts) {
          await new Promise((resolve) => setTimeout(resolve, 1000));
          fileStatus = await ai.files.get({ name: uploadedFile.name });
          attempts++;

          if (fileStatus.state === "FAILED") {
            console.warn("File processing failed for:", video.webVideoUrl);
            break;
          }
        }

        if (fileStatus.state !== "ACTIVE") {
          console.warn("File processing timed out for:", video.webVideoUrl);
          continue;
        }

        // Generate transcript using Gemini with structured output
        const transcriptResponse = await ai.models.generateContent({
          model: "gemini-2.5-flash",
          contents: createUserContent([
            createPartFromUri(uploadedFile.uri, uploadedFile.mimeType),
            `Analyze this TikTok video and provide a clean, structured transcript. Focus on the key content elements that matter for understanding the creator's style and message.

Extract and format as follows:
1. SPOKEN_CONTENT: All narration, voiceover, or spoken words (clean, no filler words unless meaningful)
2. VISUAL_CONTEXT: Brief description of main visual elements that support the content
3. KEY_MOMENTS: Important transitions or emphasis points

Keep it concise and focused on content that helps understand the creator's messaging style, topics, and audience engagement approach.`,
          ]),
          config: {
            responseMimeType: "application/json",
            responseSchema: {
              type: "object",
              properties: {
                spoken_content: {
                  type: "string",
                  description:
                    "Clean transcript of all spoken words and narration",
                },
                visual_context: {
                  type: "string",
                  description: "Brief description of main visual elements",
                },
                key_moments: {
                  type: "array",
                  items: { type: "string" },
                  description: "Important transitions or emphasis points",
                },
              },
              required: ["spoken_content", "visual_context", "key_moments"],
            },
          },
        });

        let transcript = "";
        try {
          const transcriptData = JSON.parse(transcriptResponse.text || "{}");

          // Format the structured transcript into a clean readable format
          const parts = [];

          if (transcriptData.spoken_content) {
            parts.push(`NARRATION: ${transcriptData.spoken_content}`);
          }

          if (transcriptData.visual_context) {
            parts.push(`VISUALS: ${transcriptData.visual_context}`);
          }

          if (
            transcriptData.key_moments &&
            transcriptData.key_moments.length > 0
          ) {
            parts.push(
              `KEY MOMENTS: ${transcriptData.key_moments.join(" | ")}`,
            );
          }

          transcript = parts.join("\n\n");
        } catch (error) {
          console.warn(
            "Failed to parse structured transcript, using raw response",
          );
          transcript = transcriptResponse.text || "";
        }

        // TikTok videos don't have comments in this API response format
        const comments: { commentUsername: string; commentText: string }[] = [];

        const videoData = {
          videoUrl: video.webVideoUrl,
          title: video.text || "No Title",
          views: video.playCount || 0,
          likes: video.diggCount || 0,
          commentCount: video.commentCount || 0,
          comments,
          platform: "tiktok",
          transcript,
        };

        await ctx.runMutation(
          internal.exp__creatorInsights.exp__createUpdateCreatorVideo,
          {
            creatorId: args.creatorId,
            data: videoData,
          },
        );

        // Clean up uploaded file
        try {
          await ai.files.delete({ name: uploadedFile.name });
        } catch (error) {
          console.warn("Failed to delete uploaded file:", error);
        }
      } catch (error) {
        console.error(
          "Error processing TikTok video:",
          video.webVideoUrl,
          error,
        );
        continue;
      }
    }

    // Generate creator insights after processing videos
    await ctx.runAction(internal.generate.exp__generateCreatorInsights, {
      creatorId: args.creatorId,
    });
  },
});

// New mutations for updating creator profile content niche and topics
export const exp__updateCreatorContentNiche = mutation({
  args: {
    creatorId: v.id("exp__creatorProfile"),
    contentNiche: v.array(v.string()),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);

    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    // Update the creator profile with new content niche
    await ctx.db.patch(args.creatorId, {
      contentNiche: args.contentNiche,
    });

    return args.creatorId;
  },
});

export const exp__updateCreatorTopTopics = mutation({
  args: {
    creatorId: v.id("exp__creatorProfile"),
    topContentTopics: v.array(v.string()),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);

    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    // Update the creator profile with new top content topics
    await ctx.db.patch(args.creatorId, {
      topContentTopics: args.topContentTopics,
    });

    return args.creatorId;
  },
});

export const exp__updateCreatorContentNicheAndTopics = mutation({
  args: {
    creatorId: v.id("exp__creatorProfile"),
    contentNiche: v.array(v.string()),
    topContentTopics: v.array(v.string()),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);

    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    // Update the creator profile with both content niche and topics
    await ctx.db.patch(args.creatorId, {
      contentNiche: args.contentNiche,
      topContentTopics: args.topContentTopics,
    });

    return args.creatorId;
  },
});
