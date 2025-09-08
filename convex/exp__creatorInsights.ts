import { ConvexError, v } from "convex/values";
import {
  GoogleGenAI,
  createPartFromUri,
  createUserContent,
} from "@google/genai";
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
import OpenAI from "openai";
import { getAuthUserId } from "@convex-dev/auth/server";

const openRouter = new OpenAI({
  baseURL: "https://openrouter.ai/api/v1",
  apiKey: process.env.OPENROUTER_API_KEY,
});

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

    const profileData = {
      creatorId: creatorId,
      handle: args.handle,
      platform: "youtube",
      name: channel.snippet.title,
      image: channel.snippet.thumbnails.high.url,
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

    // 2. Get creator videos and update db
    const videoIdsResponse = await fetch(
      `https://www.googleapis.com/youtube/v3/search?key=${process.env.YOUTUBE_API_KEY}&channelId=${channel.id}&part=snippet,id&order=date&maxResults=10&type=video`,
    );

    if (!videoIdsResponse.ok) {
      throw new ConvexError("Failed to fetch creator videos");
    }

    const videoIdsData = await videoIdsResponse.json();

    console.log(
      "Video IDs",
      videoIdsData.items.map(
        (item: { id: { videoId: string } }) => item.id.videoId,
      ),
    );

    await ctx.scheduler.runAfter(
      0,
      internal.exp__creatorInsights.exp__processCreatorVideoYT,
      {
        videoIds: videoIdsData.items.map(
          (item: { id: { videoId: string } }) => item.id.videoId,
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
      image: v.optional(v.string()),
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

    await ctx.runAction(
      internal.exp__creatorInsights.exp__generateCreatorInsights,
      {
        creatorId: args.creatorId,
      },
    );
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
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const limit = args.limit || 5;

    const videos = await ctx.db
      .query("exp__creatorVideos")
      .withIndex("byCreatorId", (q) => q.eq("creatorId", args.creatorId))
      .collect();

    // Sort by views (descending) and take top N
    return videos
      .sort((a, b) => (b.views || 0) - (a.views || 0))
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
      .unique();

    return profile;
  },
});

export const exp__generateCreatorInsights = internalAction({
  args: {
    creatorId: v.id("exp__creatorProfile"),
  },
  handler: async (ctx, args) => {
    const creatorProfile = await ctx.runQuery(
      api.exp__creatorInsights.exp__getCreatorProfile,
      {
        creatorId: args.creatorId,
      },
    );

    if (!creatorProfile) {
      throw new ConvexError("Creator profile not found");
    }

    const creatorVideos = await ctx.runQuery(
      internal.exp__creatorInsights.exp__getAllCreatorVideos,
      {
        creatorId: args.creatorId,
      },
    );

    console.log("Creator Videos", creatorVideos);

    const prompt = `You are an expert content analyst. I will provide you with a creator's profile and video data. Please analyze it and provide insights.

CRITICAL INSTRUCTIONS:
- Write COMPLETE responses for all fields
- NEVER truncate or cut off your analysis mid-sentence
- Each analysis section must be exactly 250-300 words
- Finish every sentence and paragraph completely

ANALYSIS REQUIREMENTS:

1. Content Niche: Identify the primary content categories/niches based on video topics and style. Return as an ARRAY of strings (Maximum 2). Example: ["Personal Development", "Psychology"]

2. Top Content Topics: List most prominent topics/themes covered in their content as an ARRAY of strings (Maximum 5). Example: ["Mental Health", "Success Tips", "Relationships", "Self-Improvement", "Mindset"]

3. Content Style Analysis: Write a COMPLETE 250-300 word detailed analysis of their content creation style. Must include:
- Video structure and format
- Presentation approach
- Production quality
- Storytelling techniques
- Unique stylistic elements
- How they build credibility
- Pacing and engagement methods
IMPORTANT: Write the full analysis without cutting off. Complete every sentence.

4. Audience Analysis: Write a COMPLETE 250-300 word detailed analysis of their audience. Must include:
- Common questions/comments
- Pain points and needs
- Demographics hints
- Engagement patterns
- Community behavior
- Knowledge level
- What resonates most
IMPORTANT: Write the full analysis without cutting off. Complete every sentence.

	Example output:
	{
		"contentNiche": ["Technology", "Reviews"],
		"topContentTopics": ["Smartphone Reviews", "AI Technology", "Gaming Hardware", "Software Tutorials", "Tech News"],
		"contentStyle": "TechReview Pro employs a sophisticated blend of educational depth and entertainment value, consistently delivering comprehensive product analyses that go beyond surface-level specifications. The creator's signature approach involves methodical testing protocols, often spanning weeks or months, with detailed breakdowns of real-world performance metrics. Videos typically follow a structured format: compelling hook (usually a bold claim or surprising revelation), contextual background, systematic feature analysis, comparative benchmarking against competitors, practical use-case scenarios, and honest pros/cons assessment. The presentation style is conversational yet authoritative, using accessible language to explain complex technical concepts without dumbing down the content. Visual storytelling is heavily emphasized through high-quality B-roll, detailed close-ups, side-by-side comparisons, and custom graphics that illustrate performance data. The creator frequently incorporates personal anecdotes and real-world testing scenarios (like 'I used this as my daily driver for 30 days') to build credibility and relatability. Content pacing is deliberately measured, allowing viewers to absorb technical information while maintaining engagement through strategic use of humor, unexpected insights, and 'aha moments.' The creator consistently challenges conventional wisdom and isn't afraid to contradict popular opinions when data supports alternative conclusions, which has built a reputation for unbiased, trustworthy reviews.",
		"audienceAnalysis": "Based on comment analysis, the audience frequently asks about real-world battery life, camera performance in low light, and whether devices are worth upgrading from their current setup. Many viewers mention they're students or work in tech-related jobs, often comparing prices and asking for budget alternatives. Common pain points include devices breaking after warranty expires, frustration with planned obsolescence, and confusion about marketing claims vs actual performance. The community shows strong loyalty, with many commenting 'been watching for years' and 'always trust your reviews before buying.' Viewers often share their own experiences with products, creating detailed discussions about long-term durability and software update experiences. There's frequent debate about Android vs iOS, with passionate advocates on both sides sharing personal use cases. Many comments reveal people are researching purchases for family members or asking about compatibility with existing setups. The audience appreciates honest criticism and often thanks the creator for 'saving them money' by pointing out flaws. Gaming-related content generates comments about frame rates, thermal performance, and compatibility with specific games. Viewers frequently request follow-up videos, comparisons with competitors, and updates on long-term usage. The comment section shows a mix of tech enthusiasts who understand technical jargon and casual users asking for simple explanations. Many express frustration with other reviewers who seem biased or sponsored, praising this channel for transparency."
	}
	Here is the creator data:

Creator Profile:
${JSON.stringify(creatorProfile, null, 2)}

Recent Videos:
${JSON.stringify(creatorVideos, null, 2)}`;

    console.log("Prompt", prompt);

    const response = await openRouter.chat.completions.create({
      model: "anthropic/claude-3.5-sonnet:beta",
      messages: [{ role: "user", content: prompt }],
      max_tokens: 8000, // Increased to ensure complete responses
      temperature: 0.7,
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "creator_insights",
          strict: true,
          schema: {
            type: "object",
            properties: {
              contentNiche: {
                type: "array",
                description:
                  "Primary content categories/niches as an array of strings (max 2). MUST be an array, not a single string.",
                items: { type: "string" },
                maxItems: 2,
                minItems: 1,
              },
              topContentTopics: {
                type: "array",
                description:
                  "Most prominent topics/themes covered in content (max 5)",
                items: { type: "string" },
                maxItems: 5,
              },
              contentStyle: {
                type: "string",
                description:
                  "COMPLETE detailed analysis of exactly 250-300 words about content creation style. Include video structure, presentation, production quality, storytelling, and engagement methods. NEVER truncate or cut off this response. Write the full analysis.",
                minLength: 200,
              },
              audienceAnalysis: {
                type: "string",
                description:
                  "COMPLETE detailed analysis of exactly 250-300 words about the audience. Include demographics, engagement patterns, and what resonates most. NEVER truncate or cut off this response. Write the full analysis.",
                minLength: 200,
              },
            },
            required: [
              "contentNiche",
              "topContentTopics",
              "contentStyle",
              "audienceAnalysis",
            ],
            additionalProperties: false,
          },
        },
      },
    });

    console.log("Response", response);

    let insights;
    try {
      const content = response.choices[0].message.content;
      if (typeof content !== "string") {
        throw new Error("Response content is not a string");
      }

      // Direct parsing - the response is guaranteed to match our schema
      insights = JSON.parse(content) as {
        contentNiche: string[];
        topContentTopics: string[];
        contentStyle: string;
        audienceAnalysis: string;
      };

      // Validate that responses are complete (not truncated)
      const isContentStyleComplete =
        insights.contentStyle &&
        insights.contentStyle.length > 200 &&
        !insights.contentStyle.endsWith("...") &&
        insights.contentStyle.split(" ").length > 30;

      const isAudienceAnalysisComplete =
        insights.audienceAnalysis &&
        insights.audienceAnalysis.length > 200 &&
        !insights.audienceAnalysis.endsWith("...") &&
        insights.audienceAnalysis.split(" ").length > 30;

      if (!isContentStyleComplete) {
        console.warn(
          "Content style analysis appears truncated:",
          insights.contentStyle?.slice(-100),
        );
        console.warn("Content style length:", insights.contentStyle?.length);
      }

      if (!isAudienceAnalysisComplete) {
        console.warn(
          "Audience analysis appears truncated:",
          insights.audienceAnalysis?.slice(-100),
        );
        console.warn(
          "Audience analysis length:",
          insights.audienceAnalysis?.length,
        );
      }
    } catch (error) {
      console.error("Failed to parse insights:", error);
      console.error("Raw content:", response.choices[0].message.content);
      throw new ConvexError("Failed to parse AI response. Please try again.");
    }
    await ctx.runMutation(
      internal.exp__creatorInsights.exp__createUpdateCreatorProfile,
      {
        creatorId: args.creatorId,
        data: {
          creatorId: creatorProfile.creatorId,
          name: creatorProfile.name,
          handle: creatorProfile.handle,
          platform: creatorProfile.platform,
          bio: creatorProfile.bio,
          followers: creatorProfile.followers,
          videos: creatorProfile.videos,
          image: creatorProfile.image,
          contentNiche: insights.contentNiche,
          topContentTopics: insights.topContentTopics,
          contentStyle: insights.contentStyle,
          audienceAnalysis: insights.audienceAnalysis,
        },
      },
    );

    return insights;
  },
});

export const exp__generateHooks = action({
  args: {
    creatorId: v.id("exp__creatorProfile"),
    direction: v.optional(v.string()),
  },
  handler: async (
    ctx,
    args,
  ): Promise<{
    hooks: Array<{
      text: string;
      category: string;
      reasoning: string;
      potentialPaths: string[];
    }>;
  }> => {
    const creatorProfile = await ctx.runQuery(
      api.exp__creatorInsights.exp__getCreatorProfile,
      {
        creatorId: args.creatorId,
      },
    );

    if (!creatorProfile) {
      throw new ConvexError("Creator profile not found");
    }

    const creatorVideos = await ctx.runQuery(
      internal.exp__creatorInsights.exp__getAllCreatorVideos,
      {
        creatorId: args.creatorId,
      },
    );

    if (!creatorVideos) {
      throw new ConvexError("Creator videos not found");
    }

    // Get transcripts for style analysis
    const transcripts = creatorVideos
      .filter((video) => video.transcript && video.transcript.length > 100)
      .map((video) => ({
        title: video.title,
        transcript: video.transcript,
        views: video.views,
      }))
      .sort((a, b) => (b.views || 0) - (a.views || 0)) // Sort by views, highest first
      .slice(0, 3); // Use top 3 most viewed videos with transcripts

    // Get previously liked hooks for AI learning
    const likedHooks = await ctx.runQuery(
      api.exp__creatorInsights.exp__getLikedHooks,
      {
        creatorId: args.creatorId,
        limit: 20, // Get up to 20 most recent liked hooks
      },
    );

    const prompt = `You are an expert copywriter specializing in creating engaging hooks for social media content.

Generate 10 unique and compelling hooks that will inspire new, original content ideas for this creator. Do NOT base hooks on their previous videos - instead, create fresh angles and topics that align with their style and niche while pushing into new territory.

CRITICAL HOOK FORMAT REQUIREMENTS:
- Each hook MUST be exactly ONE sentence
- Keep hooks SHORT and punchy (maximum 15-20 words)
- No multiple sentences or follow-up questions
- No "What if..." followed by another "What if..." - pick ONE concept per hook
- Make them immediately attention-grabbing and curiosity-inducing

PERFECT HOOK EXAMPLES:
✅ "Here's the truth about being a trophy wife"
✅ "If you want to travel to over 20 countries this year for under $1000, stop scrolling!"
✅ "This is why your morning routine is keeping you broke"
✅ "I tried the 5AM club for 30 days and here's what happened"
✅ "Nobody talks about this side effect of working from home"
✅ "This grocery store hack saved me $200 last month"
✅ "Your therapist won't tell you this about anxiety"

BAD HOOK EXAMPLES (TOO LONG):
❌ "What if you could rewrite your brain's default settings? What if you could choose confidence over doubt, or calm over chaos?"
❌ "Have you ever wondered why some people seem to have it all figured out while others struggle with the same problems over and over again?"
❌ "I want to talk to you about something that's been on my mind lately, and I think it's something that affects all of us in different ways."

HOOK STYLE REQUIREMENTS:
The hooks must match the creator's EXACT speaking style, tone, and hook patterns. Study their transcripts carefully to understand:
- How they typically open their videos (their hook patterns)
- Their vocabulary choices and specific phrases
- Their tone (casual/formal, energetic/calm, conversational/authoritative)
- How they address their audience
- Their sentence structure and rhythm
- Any catchphrases, expressions, or unique speaking patterns

Here is the creator profile:

Name: ${creatorProfile.name}
Content Niche: ${creatorProfile.contentNiche?.join(", ")}
Content Style: ${creatorProfile.contentStyle}
Top Topics: ${creatorProfile.topContentTopics?.join(", ")}
Audience Analysis: ${creatorProfile.audienceAnalysis}

${
  transcripts.length > 0
    ? `
CREATOR'S ACTUAL SPEAKING STYLE (from their top-performing videos):
${transcripts
  .map(
    (t, index) => `
Video ${index + 1}: "${t.title}" (${t.views?.toLocaleString()} views)
Transcript: ${t.transcript?.slice(0, 800)}${(t.transcript?.length || 0) > 800 ? "..." : ""}
`,
  )
  .join("\n")}

HOOK STYLE ANALYSIS: Based on the transcripts above, analyze how this creator typically opens their videos:
- What words/phrases do they use to grab attention?
- How do they structure their opening statements?
- What's their typical tone and energy level?
- How do they connect with their audience in the first few seconds?
- Do they use questions, statements, stories, or other patterns?

The hooks you generate MUST sound like ${creatorProfile.name} wrote them, using their exact vocabulary, tone, and opening patterns.`
    : `
Note: No transcripts available for this creator. Generate hooks based on their content style and niche, using engaging copywriting techniques.`
}

${
  likedHooks.length > 0
    ? `
PREVIOUSLY LIKED HOOKS ANALYSIS:
This creator has previously liked the following hooks. Use these as reference to understand their preferences, but DO NOT copy them directly. Instead, analyze the patterns, styles, and themes that resonate with them:

${likedHooks
  .map(
    (hook, index) => `
${index + 1}. "${hook.hookText}"
   Category: ${hook.hookCategory}
   Why it worked: ${hook.hookReasoning}
   ${hook.originalDirection ? `Original Theme: ${hook.originalDirection}` : ""}
`,
  )
  .join("")}

LEARNING INSIGHTS: Based on the liked hooks above, identify the common patterns in:
- Hook structure and style preferences
- Topics and themes that resonate
- Emotional triggers that work well
- Language patterns and vocabulary choices
- Categories they prefer (questions, stories, controversy, etc.)

Use these insights to generate new hooks that follow similar successful patterns while being completely original and fresh. The goal is to create hooks that will likely resonate based on their demonstrated preferences, but avoid repetition.`
    : ""
}

${
  args.direction
    ? `Focus Theme: "${args.direction}". Generate hooks that specifically address this topic or theme in new and unexpected ways. For example, if the theme is "breakups", create fresh angles on dealing with relationship endings, moving on, and personal growth. If it's "family time", develop novel approaches to exploring family bonds, quality time, and creating memories together. Ensure the hooks maintain the creator's style while pushing into unexplored territory within this theme.`
    : ""
}

Please generate 10 hooks that:
1. Are EXACTLY ONE SENTENCE each (maximum 15-20 words)
2. Sound EXACTLY like ${creatorProfile.name} speaking - use their specific vocabulary, phrases, and opening patterns from the transcripts
3. Match their established tone, energy level, and way of addressing their audience
4. Follow the same hook structure patterns they use in their actual videos
5. Focus on their main content niches but explore completely new topics and angles${
      args.direction ? ` while incorporating the theme "${args.direction}"` : ""
    }
6. Use proven copywriting techniques while maintaining their authentic voice
7. Are unique and varied in structure, but consistent with their speaking style
8. Would resonate with their specific audience demographics and interests
9. Maintain consistency with their engagement style and typical opening phrases
10. Push boundaries into fresh, unexplored content areas within their niche
11. Sound natural and authentic to their voice - as if they wrote them themselves
12. Are SHORT, punchy, and immediately grab attention

CRITICAL REMINDER:
- ONE sentence only
- Maximum 15-20 words
- No follow-up questions or multiple concepts
- Make every word count
- Create immediate curiosity or intrigue

Each hook should be indistinguishable from how ${creatorProfile.name} would naturally open a video, but in a concise, punchy format. Study their transcript patterns closely and mirror their exact style while keeping it SHORT.`;

    const response = await openRouter.chat.completions.create({
      model: "google/gemini-2.5-flash",
      messages: [{ role: "user", content: prompt }],
      max_tokens: 6000, // Ensure enough tokens for 20 complete hooks
      temperature: 0.8,
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "content_hooks",
          strict: true,
          schema: {
            type: "object",
            properties: {
              hooks: {
                type: "array",
                description: "Array of 10 unique and compelling hooks",
                items: {
                  type: "object",
                  properties: {
                    text: {
                      type: "string",
                      description:
                        "The actual hook text - must be exactly ONE sentence, maximum 15-20 words, complete and engaging",
                      maxLength: 150, // Enforce reasonable character limit
                    },
                    category: {
                      type: "string",
                      description:
                        "Type of hook (e.g., Question Hook, Story Hook, Controversy Hook)",
                    },
                    reasoning: {
                      type: "string",
                      description:
                        "Complete explanation of why this hook would resonate with the audience - must not be cut off",
                    },
                    potentialPaths: {
                      type: "array",
                      description: "Short 2-3 word content directions",
                      items: {
                        type: "string",
                        maxLength: 30,
                      },
                      minItems: 3,
                      maxItems: 5,
                    },
                  },
                  required: ["text", "category", "reasoning", "potentialPaths"],
                  additionalProperties: false,
                },
                minItems: 10,
                maxItems: 10,
              },
            },
            required: ["hooks"],
            additionalProperties: false,
          },
        },
      },
    });

    console.log("Response", response);

    try {
      const content = response.choices[0].message.content;
      if (typeof content !== "string") {
        throw new Error("Response content is not a string");
      }

      // Direct parsing - the response is guaranteed to match our schema
      return JSON.parse(content) as {
        hooks: Array<{
          text: string;
          category: string;
          reasoning: string;
          potentialPaths: string[];
        }>;
      };
    } catch (error) {
      console.error("Failed to parse hooks:", error);
      console.error("Raw content:", response.choices[0].message.content);
      throw new ConvexError("Failed to parse AI response. Please try again.");
    }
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
      .filter((video) => video.transcript && video.transcript.length > 100)
      .map((video) => ({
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
        ? `\n\nCreator's Speaking Style (from recent videos):\n${transcripts.map((t) => `"${t.title}": ${t.transcript}`).join("\n\n")}`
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

    const response = await openRouter.chat.completions.create({
      model: "google/gemini-2.5-flash",
      messages: [{ role: "user", content: prompt }],
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "script_section",
          strict: true,
          schema: {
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
            additionalProperties: false,
          },
        },
      },
    });

    try {
      const content = response.choices[0].message.content;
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
      console.error("Raw content:", response.choices[0].message.content);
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
    return await ctx.db.insert("exp__likedHooks", {
      creatorId: args.creatorId,
      hookText: args.hookText,
      hookCategory: args.hookCategory,
      hookReasoning: args.hookReasoning,
      potentialPaths: args.potentialPaths,
      originalDirection: args.originalDirection,
      likedAt: Date.now(),
    });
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

export const exp__rewriteSection = action({
  args: {
    creatorId: v.id("exp__creatorProfile"),
    originalText: v.string(),
    guidance: v.optional(v.string()),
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
    fullSectionContent: v.string(),
  },
  handler: async (ctx, args): Promise<string> => {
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
      .filter((video) => video.transcript && video.transcript.length > 100)
      .map((video) => ({
        title: video.title,
        transcript: video.transcript,
      }))
      .slice(0, 3); // Use up to 3 most recent videos

    const guidanceInstruction = args.guidance
      ? `\n\nSpecific guidance: "${args.guidance}"`
      : "";

    const transcriptContext =
      transcripts.length > 0
        ? `\n\nCreator's Speaking Style (from recent videos):\n${transcripts.map((t) => `"${t.title}": ${t.transcript}`).join("\n\n")}`
        : "";

    const prompt = `You are an expert script writer helping to improve a ${args.sectionType} section.

Creator Profile:
- Name: ${creatorProfile.name}
- Content Style: ${creatorProfile.contentStyle}
- Top Topics: ${creatorProfile.topContentTopics?.join(", ")}
- Audience: ${creatorProfile.audienceAnalysis}

CRITICAL: You must rewrite in ${creatorProfile.name}'s exact voice and speaking style. Study their transcripts below to understand:
- Their vocabulary choices and phrases they commonly use
- How they structure sentences and thoughts
- Their tone (casual/formal, energetic/calm, etc.)
- Specific words, expressions, or catchphrases they use
- How they address their audience
- Their pacing and rhythm of speech
- Any unique speaking patterns or mannerisms

${transcriptContext}

Full section context: "${args.fullSectionContent}"

Original text to rewrite: "${args.originalText}"${guidanceInstruction}

Task: Rewrite ONLY the selected text to be more engaging, clear, and aligned with the creator's style. The rewritten text should:
1. Sound EXACTLY like ${creatorProfile.name} would say it
2. Use their specific vocabulary, phrases, and speaking patterns from the transcripts
3. Maintain the same general meaning and purpose
4. Flow naturally within the full section context
5. Match their tone, energy level, and way of addressing the audience
6. Be more compelling and engaging
7. Follow any specific guidance provided
8. Include their typical expressions or transitions if appropriate

IMPORTANT: This should sound like ${creatorProfile.name} speaking directly to their audience, not like a generic rewrite. Pay close attention to how they naturally speak in the transcripts provided.

Return only the rewritten text, nothing else.`;

    const response = await openRouter.chat.completions.create({
      model: "google/gemini-2.5-flash",
      messages: [{ role: "user", content: prompt }],
    });

    const rewrittenText = response.choices[0].message.content?.trim();

    if (!rewrittenText) {
      throw new ConvexError(
        "Failed to generate rewritten text. Please try again.",
      );
    }

    return rewrittenText;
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
    const profileData = {
      creatorId: creatorId,
      handle: args.handle,
      platform: "instagram",
      name:
        instagramProfileData?.name ||
        firstVideo.ownerFullName ||
        firstVideo.ownerUsername ||
        args.handle,
      image: instagramProfileData?.image || "",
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

// Helper function to get Instagram video stats when auth tokens are available
const getInstagramVideoInsights = async (
  // eslint-disable-next-line @typescript-eslint/ban-types
  ctx: { runQuery: Function },
  videoUrl: string,
  creatorId: Id<"creators"> | undefined,
): Promise<{ views: number; likes: number; shares: number } | null> => {
  if (!creatorId) {
    return null; // No creator linked, can't get auth tokens
  }

  try {
    // Get the creator's auth tokens
    const creatorAuthTokens = await ctx.runQuery(
      internal.creators.getCreatorAuthTokens,
      { creatorId: creatorId },
    );

    if (!creatorAuthTokens?.instagram?.length) {
      return null; // No Instagram auth tokens
    }

    // Extract shortcode from Instagram URL
    const urlParts = videoUrl.split("/");
    const shortcode = urlParts[4];

    if (!shortcode) {
      return null;
    }

    // Try each Instagram account until we find the media
    for (const account of creatorAuthTokens.instagram) {
      try {
        // Find media ID by shortcode (similar to getVideoStats in socials.ts)
        let mediaId = null;
        let after = null;
        let hasMore = true;

        while (hasMore && !mediaId) {
          const url = new URL(`https://graph.instagram.com/me/media`);
          url.searchParams.set(
            "fields",
            "id,caption,media_type,timestamp,permalink,shortcode",
          );
          url.searchParams.set("access_token", account.accessToken);
          url.searchParams.set("limit", "50");

          if (after) {
            url.searchParams.set("after", after);
          }

          const allMediaResponse = await fetch(url.toString());

          if (!allMediaResponse.ok) {
            break; // Try next account
          }

          const allMedia = await allMediaResponse.json();

          const matchingMedia = allMedia.data?.find(
            (media: { shortcode: string }) => media.shortcode === shortcode,
          );

          if (matchingMedia) {
            mediaId = matchingMedia.id;
            break;
          }

          hasMore = allMedia.paging?.next ? true : false;
          after = allMedia.paging?.cursors?.after || null;

          if (hasMore) {
            await new Promise((resolve) => setTimeout(resolve, 500));
          }
        }

        if (mediaId) {
          // Get insights for this media
          const insightsResponse = await fetch(
            `https://graph.instagram.com/v22.0/${mediaId}/insights?metric=comments,likes,saved,shares,views&period=lifetime&access_token=${account.accessToken}`,
          );

          if (insightsResponse.ok) {
            const insightsData = await insightsResponse.json();

            return {
              views:
                insightsData.data.find(
                  (metric: { name: string }) => metric.name === "views",
                )?.values[0]?.value || 0,
              likes:
                insightsData.data.find(
                  (metric: { name: string }) => metric.name === "likes",
                )?.values[0]?.value || 0,
              shares:
                insightsData.data.find(
                  (metric: { name: string }) => metric.name === "shares",
                )?.values[0]?.value || 0,
            };
          }
        }
      } catch (error) {
        console.warn(`Error getting insights for ${account.handle}:`, error);
        continue;
      }
    }

    return null;
  } catch (error) {
    console.warn("Could not get Instagram insights:", error);
    return null;
  }
};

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
        console.log("Processing Instagram video", video.url);

        // Download the video directly using headers for better compatibility
        const headers = {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36",
          Accept: "video/*, */*",
          "Accept-Language": "en-US,en;q=0.9",
          Connection: "keep-alive",
        };

        const response = await fetch(video.url, { headers });
        if (!response.ok) {
          console.warn(
            `Failed to download video: ${response.status} ${response.statusText}`,
            video.url,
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
          const urlLower = video.url.toLowerCase();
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
          console.warn("Failed to upload video to Gemini:", video.url);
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
            console.warn("File processing failed for:", video.url);
            break;
          }
        }

        if (fileStatus.state !== "ACTIVE") {
          console.warn("File processing timed out for:", video.url);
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
        let videoViews = video.likesCount || 0; // Use likes as proxy for engagement
        let videoLikes = video.likesCount || 0;

        const insights = await getInstagramVideoInsights(
          ctx,
          video.url,
          creatorProfile.creatorId,
        );

        if (insights) {
          videoViews = insights.views;
          videoLikes = insights.likes;
          // Note: shares data would be available here if insights are retrieved
        }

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
        console.error("Error processing Instagram video:", video.url, error);
        continue;
      }
    }

    // Generate creator insights after processing videos
    await ctx.runAction(
      internal.exp__creatorInsights.exp__generateCreatorInsights,
      {
        creatorId: args.creatorId,
      },
    );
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

    if (!tiktokVideos || tiktokVideos.length === 0) {
      throw new ConvexError("No TikTok videos found for this creator");
    }

    // Extract basic profile info from the first video
    const firstVideo = tiktokVideos[0];
    const profileData = {
      creatorId: creatorId,
      handle: args.handle,
      platform: "tiktok",
      name: firstVideo.authorMeta.name || firstVideo.authorMeta.nickName,
      image: firstVideo.authorMeta.avatar || "",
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
        const downloadUrl = await ctx.runAction(api.socials.getDownloadUrl, {
          url: video.webVideoUrl,
        });

        if (!downloadUrl) {
          console.warn(
            "Could not get download URL for video:",
            video.webVideoUrl,
          );
          continue;
        }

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
    await ctx.runAction(
      internal.exp__creatorInsights.exp__generateCreatorInsights,
      {
        creatorId: args.creatorId,
      },
    );
  },
});
