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
import { getAuthUserId } from "@convex-dev/auth/server";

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
      `https://www.googleapis.com/youtube/v3/search?key=${process.env.YOUTUBE_API_KEY}&channelId=${channel.id}&part=snippet,id&order=date&maxResults=5&type=video`,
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

    const ai = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY || "",
    });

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

Here is the creator data:

Creator Profile:
${JSON.stringify(creatorProfile, null, 2)}

Recent Videos:
${JSON.stringify(creatorVideos, null, 2)}`;

    console.log("Prompt", prompt);

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: createUserContent([prompt]),
      config: {
        responseMimeType: "application/json",
        responseSchema: {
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
            },
            audienceAnalysis: {
              type: "string",
              description:
                "COMPLETE detailed analysis of exactly 250-300 words about the audience. Include demographics, engagement patterns, and what resonates most. NEVER truncate or cut off this response. Write the full analysis.",
            },
          },
          required: [
            "contentNiche",
            "topContentTopics",
            "contentStyle",
            "audienceAnalysis",
          ],
        },
      },
    });

    console.log("Response", response);

    let insights;
    try {
      const content = response.text;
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
      console.error("Raw content:", response.text);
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

export const exp__generateHooksWithSearch = action({
  args: {
    creatorId: v.id("exp__creatorProfile"),
    direction: v.string(), // Required for search-powered generation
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
      sources?: Array<{
        id: number;
        title: string;
        url: string;
        snippet: string;
      }>;
    }>;
    searchQueries: string[];
    searchResults: string;
    sources: Array<{
      id: number;
      title: string;
      url: string;
      snippet: string;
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

    const ai = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY || "",
    });

    // Define the grounding tool for Google Search
    const groundingTool = {
      googleSearch: {},
    };

    const prompt = `You are an expert copywriter specializing in creating engaging hooks for social media content. You have access to Google Search to find real-time information and facts.

Generate 20 unique and compelling hooks about "${args.direction}" that will inspire new, original content ideas for this creator. Use Google Search to find current, factual information about this topic to ensure your hooks are accurate, timely, and backed by real data.

🚨 CRITICAL: These hooks are the EXACT FIRST SENTENCE the creator will say when they start recording their video. NOT abstract thoughts or concepts - but the literal opening words they speak to their camera/audience.

SEARCH AND FACT-CHECKING REQUIREMENTS:
- Search for current information about "${args.direction}"
- Find recent news, statistics, trends, or developments
- Verify any claims or facts you want to include in hooks
- Use real data points, numbers, or recent events when relevant
- Ensure hooks reference accurate, up-to-date information

CRITICAL HOOK FORMAT REQUIREMENTS:
- Each hook MUST be exactly ONE sentence that sounds like natural speech
- These are the LITERAL FIRST WORDS the creator says when they hit record
- Keep hooks SHORT and punchy (maximum 15-20 words)
- No multiple sentences or follow-up questions
- No "What if..." followed by another "What if..." - pick ONE concept per hook
- Make them immediately attention-grabbing and curiosity-inducing
- Must sound like someone actually speaking, not writing
- Include specific facts, numbers, or recent developments when relevant

PERFECT HOOK EXAMPLES (these are the EXACT FIRST WORDS creators say on camera):
✅ "Here's the truth about being a trophy wife"
✅ "If you want to travel to over 20 countries this year for under $1000, stop scrolling!"
✅ "This is why your morning routine is keeping you broke"
✅ "I tried the 5AM club for 30 days and here's what happened"
✅ "Nobody talks about this side effect of working from home"
✅ "This grocery store hack saved me $200 last month"
✅ "Your therapist won't tell you this about anxiety"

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

🎯 OPENING LINE ANALYSIS: Based on the transcripts above, analyze the EXACT FIRST SENTENCES this creator uses to open their videos:
- What are the literal first words they say when they start talking?
- How do they structure their very first sentence to grab attention?
- What's their typical tone and energy level in those opening moments?
- How do they address their audience in the first few seconds?
- Do they use questions, statements, stories, or other patterns as opening lines?
- What specific phrases or sentence starters do they use repeatedly?

The hooks you generate MUST be the EXACT type of opening sentence ${creatorProfile.name} would naturally say when they hit record, using their precise vocabulary, tone, and opening patterns.`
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

Focus Theme: "${args.direction}". Use Google Search to find current, factual information about this topic. Generate hooks that specifically address this topic with real, verified information. For example, if the theme is about recent elections, search for actual results and developments. If it's about trending topics, find current statistics and facts. Ensure the hooks maintain the creator's style while incorporating accurate, up-to-date information.

Please generate 20 hooks that:
1. Are EXACTLY ONE SENTENCE each (maximum 15-20 words) - the LITERAL FIRST SENTENCE they say on camera
2. Sound EXACTLY like ${creatorProfile.name} speaking - use their specific vocabulary, phrases, and opening patterns from the transcripts
3. Match their established tone, energy level, and way of addressing their audience
4. Follow the same hook structure patterns they use in their actual video openings
5. Focus on the theme "${args.direction}" with factual, current information found through search
6. Use proven copywriting techniques while maintaining their authentic voice
7. Are unique and varied in structure, but consistent with their speaking style
8. Would resonate with their specific audience demographics and interests
9. Maintain consistency with their engagement style and typical opening phrases
10. Include specific facts, statistics, or recent developments when relevant
11. Sound natural and authentic to their voice - as if they actually said them on camera
12. Are SHORT, punchy, and immediately grab attention

🚨 CRITICAL REMINDER - THESE ARE SPOKEN OPENING LINES:
- ONE sentence only - the FIRST thing they say when they start recording
- Maximum 15-20 words
- No follow-up questions or multiple concepts
- Make every word count
- Create immediate curiosity or intrigue
- Must sound like natural speech, not written copy
- Include real facts and current information when relevant

Each hook should be indistinguishable from the EXACT FIRST SENTENCE ${creatorProfile.name} would naturally say when they hit record and start talking to their camera. Study their transcript opening patterns closely and mirror their precise speaking style and opening phrases while incorporating factual information about "${args.direction}".

RESPONSE FORMAT: Return your response as a valid JSON object with the following structure:
{
  "hooks": [
    {
      "text": "The actual hook text - must be exactly ONE sentence, maximum 15-20 words, complete and engaging. This should be the LITERAL FIRST SENTENCE the creator says when they start recording their video, not an abstract concept.",
      "category": "Type of hook (e.g., Question Hook, Story Hook, Controversy Hook, Fact Hook)",
      "reasoning": "Complete explanation of why this hook would resonate with the audience, including any factual basis - must not be cut off",
      "potentialPaths": ["Array of 3-4 potential follow-up directions for the video content"]
    }
  ]
}

Make sure to return exactly 20 hooks in the hooks array. Each hook must be complete with all required fields.

CRITICAL: You MUST return ONLY valid JSON. Do not include any explanatory text, markdown formatting, or code blocks. Start your response directly with { and end with }.`;

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: [
        {
          role: "user",
          parts: [{ text: prompt }],
        },
      ],
      config: {
        tools: [groundingTool],
      },
    });

    console.log("Search-powered response", response);

    let cleanContent = "";
    try {
      const content = response.text;
      if (typeof content !== "string") {
        throw new Error("Response content is not a string");
      }

      // Clean the content by removing markdown code blocks if present
      cleanContent = content.trim();

      // Remove leading text before JSON
      const jsonStart = cleanContent.indexOf("{");
      if (jsonStart > 0) {
        cleanContent = cleanContent.substring(jsonStart);
      }

      // Remove trailing text after JSON
      const jsonEnd = cleanContent.lastIndexOf("}");
      if (jsonEnd > 0 && jsonEnd < cleanContent.length - 1) {
        cleanContent = cleanContent.substring(0, jsonEnd + 1);
      }

      // Also handle markdown code blocks
      cleanContent = cleanContent
        .replace(/^```json\s*/, "")
        .replace(/\s*```$/, "")
        .trim();

      const result = JSON.parse(cleanContent) as {
        hooks: Array<{
          text: string;
          category: string;
          reasoning: string;
          potentialPaths: string[];
        }>;
      };

      // Extract search metadata if available
      const groundingMetadata = response.candidates?.[0]?.groundingMetadata;
      const searchQueries = groundingMetadata?.webSearchQueries || [];

      // Extract detailed source information
      let sources: Array<{
        id: number;
        title: string;
        url: string;
        snippet: string;
      }> = [];

      // Try to extract from groundingChunks first (new API structure)
      if (
        groundingMetadata?.groundingChunks &&
        groundingMetadata.groundingChunks.length > 0
      ) {
        sources = groundingMetadata.groundingChunks.map((chunk, index) => ({
          id: index + 1,
          title: chunk.web?.title || `Source ${index + 1}`,
          url: chunk.web?.uri || "",
          snippet:
            chunk.web?.title || "Search result used for factual information",
        }));
      }
      // If no groundingChunks, try to extract from searchEntryPoint (fallback)
      else if (groundingMetadata?.searchEntryPoint?.renderedContent) {
        const renderedContent =
          groundingMetadata.searchEntryPoint.renderedContent;
        // Extract URLs from the rendered HTML content
        const chipMatches =
          renderedContent.match(
            /<a class="chip" href="([^"]+)">([^<]+)<\/a>/g,
          ) || [];

        sources = chipMatches.map((match, index) => {
          const urlMatch = match.match(/href="([^"]+)"/);
          const titleMatch = match.match(/>([^<]+)<\/a>/);
          const url = urlMatch ? urlMatch[1] : "";
          const title = titleMatch ? titleMatch[1] : `Source ${index + 1}`;

          return {
            id: index + 1,
            title: title,
            url: url,
            snippet: `Search result: ${title}`,
          };
        });
      }

      // Create a summary of search results for user feedback
      const searchResults =
        sources.length > 0
          ? `Found ${sources.length} sources with current information about "${args.direction}"`
          : "Generated hooks with search-enhanced knowledge";

      // Distribute sources among hooks (each hook gets a subset of sources)
      const hooksWithSources = result.hooks.map((hook, index) => {
        // Distribute sources among hooks by rotating through available sources

        // If we have sources, give each hook 1-2 sources
        let hookSources: typeof sources = [];
        if (sources.length > 0) {
          // Rotate through sources so each hook gets different ones
          const sourceIndex1 = index % sources.length;
          const sourceIndex2 =
            (index + Math.floor(sources.length / 2)) % sources.length;

          hookSources = [sources[sourceIndex1]];
          if (sources.length > 1 && sourceIndex1 !== sourceIndex2) {
            hookSources.push(sources[sourceIndex2]);
          }
        }

        return {
          ...hook,
          sources: hookSources,
        };
      });

      return {
        hooks: hooksWithSources,
        searchQueries,
        searchResults,
        sources, // Keep the global sources for backward compatibility
      };
    } catch (error) {
      console.error("Failed to parse search-powered hooks:", error);
      console.error("Raw content:", response.text || "undefined");
      console.error("Cleaned content:", cleanContent);
      console.error("JSON start index:", (response.text || "").indexOf("{"));
      console.error("JSON end index:", (response.text || "").lastIndexOf("}"));
      throw new ConvexError("Failed to parse AI response. Please try again.");
    }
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

Generate 20 unique and compelling hooks that will inspire new, original content ideas for this creator. Do NOT base hooks on their previous videos - instead, create fresh angles and topics that align with their style and niche while pushing into new territory.

🚨 CRITICAL: These hooks are the EXACT FIRST SENTENCE the creator will say when they start recording their video. NOT abstract thoughts or concepts - but the literal opening words they speak to their camera/audience.

CRITICAL HOOK FORMAT REQUIREMENTS:
- Each hook MUST be exactly ONE sentence that sounds like natural speech
- These are the LITERAL FIRST WORDS the creator says when they hit record
- Keep hooks SHORT and punchy (maximum 15-20 words)
- No multiple sentences or follow-up questions
- No "What if..." followed by another "What if..." - pick ONE concept per hook
- Make them immediately attention-grabbing and curiosity-inducing
- Must sound like someone actually speaking, not writing

PERFECT HOOK EXAMPLES (these are the EXACT FIRST WORDS creators say on camera):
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

🎯 OPENING LINE ANALYSIS: Based on the transcripts above, analyze the EXACT FIRST SENTENCES this creator uses to open their videos:
- What are the literal first words they say when they start talking?
- How do they structure their very first sentence to grab attention?
- What's their typical tone and energy level in those opening moments?
- How do they address their audience in the first few seconds?
- Do they use questions, statements, stories, or other patterns as opening lines?
- What specific phrases or sentence starters do they use repeatedly?

The hooks you generate MUST be the EXACT type of opening sentence ${creatorProfile.name} would naturally say when they hit record, using their precise vocabulary, tone, and opening patterns.`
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

Please generate 20 hooks that:
1. Are EXACTLY ONE SENTENCE each (maximum 15-20 words) - the LITERAL FIRST SENTENCE they say on camera
2. Sound EXACTLY like ${creatorProfile.name} speaking - use their specific vocabulary, phrases, and opening patterns from the transcripts
3. Match their established tone, energy level, and way of addressing their audience
4. Follow the same hook structure patterns they use in their actual video openings
5. Focus on their main content niches but explore completely new topics and angles${
      args.direction ? ` while incorporating the theme "${args.direction}"` : ""
    }
6. Use proven copywriting techniques while maintaining their authentic voice
7. Are unique and varied in structure, but consistent with their speaking style
8. Would resonate with their specific audience demographics and interests
9. Maintain consistency with their engagement style and typical opening phrases
10. Push boundaries into fresh, unexplored content areas within their niche
11. Sound natural and authentic to their voice - as if they actually said them on camera
12. Are SHORT, punchy, and immediately grab attention

🚨 CRITICAL REMINDER - THESE ARE SPOKEN OPENING LINES:
- ONE sentence only - the FIRST thing they say when they start recording
- Maximum 15-20 words
- No follow-up questions or multiple concepts
- Make every word count
- Create immediate curiosity or intrigue
- Must sound like natural speech, not written copy

Each hook should be indistinguishable from the EXACT FIRST SENTENCE ${creatorProfile.name} would naturally say when they hit record and start talking to their camera. Study their transcript opening patterns closely and mirror their precise speaking style and opening phrases.`;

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
            hooks: {
              type: "array",
              description: "Array of 20 unique and compelling hooks",
              items: {
                type: "object",
                properties: {
                  text: {
                    type: "string",
                    description:
                      "The actual hook text - must be exactly ONE sentence, maximum 15-20 words, complete and engaging. This should be the LITERAL FIRST SENTENCE the creator says when they start recording their video, not an abstract concept.",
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
                    },
                    minItems: 3,
                    maxItems: 5,
                  },
                },
                required: ["text", "category", "reasoning", "potentialPaths"],
              },
              minItems: 20,
              maxItems: 20,
            },
          },
          required: ["hooks"],
        },
      },
    });

    console.log("Response", response);

    try {
      const content = response.text;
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
      console.error("Raw content:", response.text);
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

export const exp__generateHookVariations = action({
  args: {
    creatorId: v.id("exp__creatorProfile"),
    originalHook: v.object({
      text: v.string(),
      category: v.string(),
      reasoning: v.string(),
      potentialPaths: v.optional(v.array(v.string())),
    }),
    variationType: v.union(
      v.literal("variations"), // Same hook, different wording
      v.literal("same_topic"), // Same topic, different hook structures
      v.literal("same_structure"), // Same structure, different topics
    ),
    guidance: v.optional(v.string()),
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

    // Get transcripts for style analysis
    const transcripts = creatorVideos
      .filter((video) => video.transcript && video.transcript.length > 100)
      .map((video) => ({
        title: video.title,
        transcript: video.transcript,
        views: video.views,
      }))
      .sort((a, b) => (b.views || 0) - (a.views || 0))
      .slice(0, 3);

    // Get previously liked hooks for AI learning
    const likedHooks = await ctx.runQuery(
      api.exp__creatorInsights.exp__getLikedHooks,
      {
        creatorId: args.creatorId,
        limit: 20,
      },
    );

    const variationPrompts = {
      variations: `Generate 10 different variations of the EXACT SAME HOOK concept, keeping the core message and topic identical but rewording it in different ways. Each variation should:
- Express the same core idea as the original hook
- Maintain the same emotional impact and curiosity gap
- Use different wording, phrasing, or sentence structure
- Stay true to ${creatorProfile.name}'s speaking style
- Be the LITERAL FIRST SENTENCE they would say when recording

Original Hook: "${args.originalHook.text}"
Category: ${args.originalHook.category}
Reasoning: ${args.originalHook.reasoning}

Focus on creating variations that say the same thing in different ways - like having 10 different ways to express the exact same concept.`,

      same_topic: `Generate 10 hooks about the SAME TOPIC as the original hook, but using completely different hook structures and approaches. Each hook should:
- Address the same subject matter or theme
- Use different hook categories (questions, stories, controversies, statements, etc.)
- Approach the topic from different angles
- Maintain ${creatorProfile.name}'s speaking style
- Be the LITERAL FIRST SENTENCE they would say when recording

Original Hook: "${args.originalHook.text}"
Original Category: ${args.originalHook.category}
Topic/Theme: Extract the core topic from the original hook and create different structural approaches to the same subject.

Create hooks using different structures like: question hooks, story hooks, controversy hooks, statement hooks, number hooks, etc.`,

      same_structure: `Generate 10 hooks using the SAME STRUCTURE/PATTERN as the original hook, but applied to different topics relevant to ${creatorProfile.name}'s content niche. Each hook should:
- Follow the exact same sentence structure and pattern
- Apply this structure to different topics from their content areas
- Maintain the same hook category and approach
- Stay relevant to their audience and niche
- Be the LITERAL FIRST SENTENCE they would say when recording

Original Hook: "${args.originalHook.text}"
Original Category: ${args.originalHook.category}
Structure Pattern: Identify the structural pattern (e.g., "You're not X, you're Y" or "Here's what happens when..." or "I tried X for Y days and...") and apply it to different topics.

Content Areas: ${creatorProfile.topContentTopics?.join(", ")}
Content Niche: ${creatorProfile.contentNiche?.join(", ")}`,
    };

    const transcriptContext =
      transcripts.length > 0
        ? `\n\nCreator's Speaking Style (from their top-performing videos):
${transcripts
  .map(
    (t, index) => `
Video ${index + 1}: "${t.title}" (${t.views?.toLocaleString()} views)
Transcript: ${t.transcript?.slice(0, 800)}${(t.transcript?.length || 0) > 800 ? "..." : ""}
`,
  )
  .join("\n")}`
        : "";

    const likedHooksContext =
      likedHooks.length > 0
        ? `\n\nPREVIOUSLY LIKED HOOKS (use these patterns for reference):
${likedHooks
  .map(
    (hook, index) => `
${index + 1}. "${hook.hookText}"
   Category: ${hook.hookCategory}
   Why it worked: ${hook.hookReasoning}
`,
  )
  .join("")}`
        : "";

    const guidanceContext = args.guidance
      ? `\n\nSPECIFIC GUIDANCE: "${args.guidance}"\nIncorporate this guidance into the hook generation while maintaining the variation type requirements.`
      : "";

    const prompt = `You are an expert copywriter specializing in creating engaging hooks for ${creatorProfile.contentNiche?.join(", ")} content.

${variationPrompts[args.variationType]}

🚨 CRITICAL HOOK FORMAT REQUIREMENTS:
- Each hook MUST be exactly ONE sentence (maximum 15-20 words)
- These are the LITERAL FIRST WORDS the creator says when they hit record
- Keep hooks SHORT and punchy
- No multiple sentences or follow-up questions
- Make them immediately attention-grabbing and curiosity-inducing
- Must sound like someone actually speaking, not writing

Creator Profile:
- Name: ${creatorProfile.name}
- Content Style: ${creatorProfile.contentStyle}
- Top Topics: ${creatorProfile.topContentTopics?.join(", ")}
- Audience: ${creatorProfile.audienceAnalysis}

${transcriptContext}${likedHooksContext}${guidanceContext}

Generate 10 hooks that sound EXACTLY like ${creatorProfile.name} would naturally say them when they start recording. Study their transcript patterns and mirror their precise speaking style.`;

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
            hooks: {
              type: "array",
              description: "Array of 10 hook variations",
              items: {
                type: "object",
                properties: {
                  text: {
                    type: "string",
                    description:
                      "The actual hook text - must be exactly ONE sentence, maximum 15-20 words",
                  },
                  category: {
                    type: "string",
                    description:
                      "Type of hook (e.g., Question Hook, Story Hook, Controversy Hook)",
                  },
                  reasoning: {
                    type: "string",
                    description:
                      "Complete explanation of why this hook would resonate with the audience",
                  },
                  potentialPaths: {
                    type: "array",
                    description: "Short 2-3 word content directions",
                    items: {
                      type: "string",
                    },
                    minItems: 3,
                    maxItems: 5,
                  },
                },
                required: ["text", "category", "reasoning", "potentialPaths"],
              },
              minItems: 10,
              maxItems: 10,
            },
          },
          required: ["hooks"],
        },
      },
    });

    try {
      const content = response.text;
      if (typeof content !== "string") {
        throw new Error("Response content is not a string");
      }

      return JSON.parse(content) as {
        hooks: Array<{
          text: string;
          category: string;
          reasoning: string;
          potentialPaths: string[];
        }>;
      };
    } catch (error) {
      console.error("Failed to parse hook variations:", error);
      console.error("Raw content:", response.text);
      throw new ConvexError("Failed to parse AI response. Please try again.");
    }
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

    const ai = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY || "",
    });

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: createUserContent([prompt]),
    });

    const rewrittenText = response.text?.trim();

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
        const videoViews = video.videoViewCount || 0;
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
