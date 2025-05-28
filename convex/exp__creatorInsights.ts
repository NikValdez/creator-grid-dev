import { ConvexError, v } from "convex/values";
import {
  action,
  internalAction,
  internalMutation,
  internalQuery,
  query,
} from "./_generated/server";
import { api, internal } from "./_generated/api";

import { Id } from "./_generated/dataModel";
import OpenAI from "openai";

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
    const existingProfile = await ctx.runQuery(
      api.exp__creatorInsights.exp__getCreatorProfile,
      {
        handle: args.handle,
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

    const data = await response.json();
    const channel = data.items?.[0];

    if (!channel) {
      throw new ConvexError("Creator profile not found");
    }

    console.log("Channel", channel);

    const profileData = {
      handle: args.handle,
      name: channel.snippet.title,
      image: channel.snippet.thumbnails.high.url,
      bio: channel.snippet.description,
      followers: parseInt(channel.statistics.subscriberCount),
      videos: parseInt(channel.statistics.videoCount),
    };

    const creatorId = await ctx.runMutation(
      internal.exp__creatorInsights.exp__createUpdateCreatorProfile,
      {
        data: profileData,
      },
    );

    if (!creatorId) {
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
        creatorId: creatorId,
      },
    );

    return creatorId;
  },
});

export const exp__createUpdateCreatorProfile = internalMutation({
  args: {
    creatorId: v.optional(v.id("exp__creatorProfile")),
    data: v.object({
      handle: v.string(),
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

export const exp__getCreatorProfile = query({
  args: {
    handle: v.optional(v.string()),
    creatorId: v.optional(v.id("exp__creatorProfile")),
  },
  handler: async (ctx, args) => {
    if (args.creatorId) {
      return await ctx.db.get(args.creatorId);
    }

    if (!args.handle) {
      throw new ConvexError("Handle is required");
    }

    const handle = args.handle.startsWith("@")
      ? args.handle.slice(1)
      : args.handle;

    const profile = await ctx.db
      .query("exp__creatorProfile")
      .withIndex("byHandle", (q) => q.eq("handle", handle as string))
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

    const prompt = `You are an expert content analyst. I will provide you with a YouTube creator's profile and video data. Please analyze it and provide insights in the following format:

1. Content Niche: Identify the primary content categories/niches based on video topics and style (Maximum 2)

2. Top Content Topics: List most prominent topics/themes covered in their content (Maximum 5)

3. Content Style Analysis: Provide a detailed analysis (200-300 words) of their content creation style, including:
- Video structure and format
- Presentation approach
- Production quality
- Storytelling techniques
- Unique stylistic elements
- How they build credibility
- Pacing and engagement methods

4. Audience Analysis: Provide a detailed analysis (200-300 words) of their audience based on:
- Common questions/comments
- Pain points and needs
- Demographics hints
- Engagement patterns
- Community behavior
- Knowledge level
- What resonates most

	Example output:
	{
		"contentNiche": "Technology & Reviews",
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
      model: "google/gemini-2.5-flash-preview-05-20",
      messages: [{ role: "user", content: prompt }],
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
                description: "Primary content categories/niches (max 2)",
                items: { type: "string" },
                maxItems: 2,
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
                  "Detailed analysis of content creation style including video structure, presentation, production quality, storytelling, and engagement methods",
              },
              audienceAnalysis: {
                type: "string",
                description:
                  "Detailed analysis of the audience including demographics, engagement patterns, and what resonates most",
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
          name: creatorProfile.name,
          handle: creatorProfile.handle,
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

    const prompt = `You are an expert copywriter specializing in creating engaging hooks for social media content.

Generate 20 unique and compelling hooks that will inspire new, original content ideas for this creator. Do NOT base hooks on their previous videos - instead, create fresh angles and topics that align with their style and niche while pushing into new territory.

Here are examples of highly effective hooks specifically for a fictional tech reviewer named TechReview Pro who focuses on detailed testing and unbiased analysis:

Question Hook: "What if I told you this $50 gadget could replace your entire home office setup?"
- Perfect for creators like TechReview Pro who do methodical testing over weeks/months
- Matches their audience's interest in thorough real-world performance metrics
- Aligns with their reputation for finding unexpected value propositions through detailed testing
- Appeals to their viewers who frequently ask about budget alternatives
- Potential Paths: ["Productivity Comparison", "Budget Setup", "Ergonomics Deep-dive", "Setup Tutorial"]

Investment Hook: "I spent $10,000 testing every flagship phone so you don't have to"
- Reinforces their signature approach of comprehensive product analysis
- Resonates with their audience who values detailed breakdowns and comparative benchmarking
- Builds on their established credibility of using products as "daily drivers" for extended periods
- Appeals to viewers who trust them for pre-purchase research
- Potential Paths: ["Feature Comparison", "Long-term Review", "Value Analysis", "Daily Usage"]

Disruption Hook: "This AI tool just made 90% of video editors obsolete overnight"
- Fits their style of challenging conventional wisdom with data-backed perspectives
- Matches their audience's interest in how new technologies impact existing workflows
- Aligns with their top content topic of "AI Technology"
- Appeals to their mix of tech enthusiast and casual user viewers
- Potential Paths: ["Workflow Comparison", "Job Impact", "AI Tutorial", "Cost Analysis"]

Controversy Hook: "Apple's biggest mistake just became Samsung's greatest opportunity"
- Perfect for their audience that frequently debates Android vs iOS
- Leverages their reputation for unbiased, trustworthy reviews
- Matches their style of providing data-backed perspectives challenging popular opinions
- Appeals to viewers frustrated with biased or sponsored reviews
- Potential Paths: ["Ecosystem Analysis", "Market Impact", "Feature Comparison", "Future Predictions"]

Secret Hook: "The secret feature hidden in your phone that tech companies don't want you to find"
- Aligns with their detailed testing protocols that uncover hidden capabilities
- Matches their audience's appreciation for practical, immediate value
- Fits their style of explaining complex technical concepts in accessible language
- Appeals to viewers who appreciate honest criticism of tech companies
- Potential Paths: ["Feature Tutorial", "Privacy Impact", "Device Comparison", "Tips Series"]

----------------

Now, here is the creator profile:

Name: ${creatorProfile.name}
Content Niche: ${creatorProfile.contentNiche?.join(", ")}
Content Style: ${creatorProfile.contentStyle}
Top Topics: ${creatorProfile.topContentTopics?.join(", ")}
Audience Analysis: ${creatorProfile.audienceAnalysis}

Content Style Details:
${creatorProfile.contentStyle}

${
  args.direction
    ? `Focus Theme: "${args.direction}". Generate hooks that specifically address this topic or theme in new and unexpected ways. For example, if the theme is "breakups", create fresh angles on dealing with relationship endings, moving on, and personal growth. If it's "family time", develop novel approaches to exploring family bonds, quality time, and creating memories together. Ensure the hooks maintain the creator's style while pushing into unexplored territory within this theme.`
    : ""
}

Please generate 20 hooks that:
1. Match the creator's established content style and voice
2. Focus on their main content niches but explore completely new topics and angles${
      args.direction ? ` while incorporating the theme "${args.direction}"` : ""
    }
3. Use proven copywriting techniques like the examples above to grab attention
4. Are unique and varied in structure, using different hook types shown in the examples
5. Would resonate with their specific audience demographics and interests
6. Maintain consistency with their engagement style
7. Push boundaries into fresh, unexplored content areas within their niche
8. Inspire truly original content that sets them apart from competitors`;

    const response = await openRouter.chat.completions.create({
      model: "google/gemini-2.5-flash-preview-05-20",
      messages: [{ role: "user", content: prompt }],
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
                description: "Array of 20 unique and compelling hooks",
                items: {
                  type: "object",
                  properties: {
                    text: {
                      type: "string",
                      description: "The actual hook text",
                    },
                    category: {
                      type: "string",
                      description:
                        "Type of hook (e.g., Question Hook, Story Hook, Controversy Hook)",
                    },
                    reasoning: {
                      type: "string",
                      description:
                        "One line explaining why this hook would resonate with the audience",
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
                minItems: 20,
                maxItems: 20,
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
      model: "google/gemini-2.5-flash-preview-05-20",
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
      model: "google/gemini-2.5-flash-preview-05-20",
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
