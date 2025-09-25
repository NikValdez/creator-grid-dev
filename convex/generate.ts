import { ConvexError, v } from "convex/values";
import { GoogleGenAI, createUserContent } from "@google/genai";
import { action, internalAction } from "./_generated/server";
import { api, internal } from "./_generated/api";

import { HOUR } from "@convex-dev/rate-limiter";
import OpenAI from "openai";
import { RateLimiter } from "@convex-dev/rate-limiter";
import { components } from "./_generated/api";
import { getAuthUserId } from "@convex-dev/auth/server";

const rateLimiter = new RateLimiter(components.rateLimiter, {
  // Creator insights AI generation rate limits (generous to avoid normal user impact)
  generateHooks: { kind: "fixed window", rate: 200, period: HOUR },
  generateHooksWithSearch: { kind: "fixed window", rate: 150, period: HOUR },
  generateHookScript: { kind: "fixed window", rate: 200, period: HOUR },
  generateHookVariations: { kind: "fixed window", rate: 200, period: HOUR },
  rewriteSection: { kind: "fixed window", rate: 200, period: HOUR },
  processCreatorProfile: { kind: "fixed window", rate: 20, period: HOUR },
  generateScript: { kind: "fixed window", rate: 200, period: HOUR },
});

// AI Provider configuration
type AIProvider = "gemini" | "openai";

const getAIProvider = (): AIProvider => {
  return (process.env.AI_PROVIDER as AIProvider) || "gemini";
};

const getGeminiClient = () => {
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY || "",
  });
};

const getOpenAIClient = () => {
  return new OpenAI({
    apiKey: process.env.GROQ_API_KEY,
    baseURL: "https://api.groq.com/openai/v1",
  });
};

// Unified AI generation function
interface GenerateOptions {
  prompt: string;
  schema?: Record<string, unknown>;
  useSearch?: boolean;
  model?: string;
}

interface GenerateWithSearchResult {
  content: string;
  searchQueries?: string[];
  sources?: Array<{
    id: number;
    title: string;
    url: string;
    snippet: string;
  }>;
  groundingMetadata?: unknown;
}

// Type definitions for video/transcript data
interface VideoTranscript {
  title: string;
  transcript?: string;
  views?: number;
}

interface LikedHook {
  hookText: string;
}

interface GroundingChunk {
  web?: {
    title?: string;
    uri?: string;
  };
}

const generateWithAI = async (options: GenerateOptions): Promise<string> => {
  const provider = getAIProvider();

  if (provider === "openai") {
    if (options.useSearch) {
      console.warn(
        "Search functionality is not supported with OpenAI provider. Falling back to regular generation.",
      );
    }

    const openai = getOpenAIClient();

    if (options.schema) {
      // Use structured output for schema-based generation
      const response = await openai.beta.chat.completions.parse({
        model: options.model || "openai/gpt-oss-120b",
        messages: [{ role: "user", content: options.prompt }],
        response_format: {
          type: "json_schema",
          json_schema: {
            name: "response",
            schema: options.schema,
          },
        },
      });

      return response.choices[0]?.message?.content || "";
    } else {
      // Regular text generation
      const response = await openai.chat.completions.create({
        model: options.model || "openai/gpt-oss-120b",
        messages: [{ role: "user", content: options.prompt }],
      });

      return response.choices[0]?.message?.content || "";
    }
  } else {
    // Gemini (default)
    const ai = getGeminiClient();

    const config: Record<string, unknown> = {};
    if (options.schema) {
      config.responseMimeType = "application/json";
      config.responseSchema = options.schema;
    }

    if (options.useSearch) {
      config.tools = [{ googleSearch: {} }];
    }

    const response = await ai.models.generateContent({
      model: options.model || "gemini-2.5-flash",
      contents: createUserContent([options.prompt]),
      config: Object.keys(config).length > 0 ? config : undefined,
    });

    return response.text?.trim() || "";
  }
};

// Special function for search-powered generation (Gemini only)
const generateWithSearchAI = async (
  options: GenerateOptions,
): Promise<GenerateWithSearchResult> => {
  const provider = getAIProvider();

  if (provider === "openai") {
    console.warn(
      "Search functionality is not supported with OpenAI provider. Using regular generation.",
    );
    const content = await generateWithAI(options);
    return {
      content,
      searchQueries: [],
      sources: [],
    };
  }

  // Gemini with search
  const ai = getGeminiClient();
  const groundingTool = { googleSearch: {} };

  const response = await ai.models.generateContent({
    model: options.model || "gemini-2.5-flash",
    contents: [
      {
        role: "user",
        parts: [{ text: options.prompt }],
      },
    ],
    config: {
      tools: [groundingTool],
    },
  });

  const content = response.text?.trim() || "";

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
    sources = groundingMetadata.groundingChunks.map(
      (chunk: GroundingChunk, index: number) => ({
        id: index + 1,
        title: chunk.web?.title || `Source ${index + 1}`,
        url: chunk.web?.uri || "",
        snippet:
          chunk.web?.title || "Search result used for factual information",
      }),
    );
  }
  // If no groundingChunks, try to extract from searchEntryPoint (fallback)
  else if (groundingMetadata?.searchEntryPoint?.renderedContent) {
    const renderedContent = groundingMetadata.searchEntryPoint.renderedContent;
    // Extract URLs from the rendered HTML content
    const chipMatches =
      renderedContent.match(/<a class="chip" href="([^"]+)">([^<]+)<\/a>/g) ||
      [];

    sources = chipMatches.map((match: string, index: number) => {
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

  return {
    content,
    searchQueries,
    sources,
    groundingMetadata,
  };
};

// Helper function to format rewritten text as rich text (minimal processing to preserve structure)
const formatRewrittenTextAsRichText = (content: string): string => {
  let formatted = content.trim();

  // Handle basic markdown formatting
  formatted = formatted.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  formatted = formatted.replace(/\*([^*]+)\*/g, "<em>$1</em>");

  // Very simple approach: just handle the most common patterns
  const lines = formatted.split("\n");
  const processedLines: string[] = [];
  let currentList: string[] = [];
  let inList = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();

    if (!line) {
      // Empty line - close any open list and add line break
      if (inList && currentList.length > 0) {
        processedLines.push(`<ul>${currentList.join("")}</ul>`);
        currentList = [];
        inList = false;
      }
      processedLines.push(""); // Keep empty lines for spacing
      continue;
    }

    if (line.startsWith("• ") || line.startsWith("- ")) {
      // Bullet point
      if (!inList) {
        inList = true;
      }
      currentList.push(`<li>${line.substring(2)}</li>`);
    } else {
      // Regular text line
      if (inList && currentList.length > 0) {
        // Close the current list first
        processedLines.push(`<ul>${currentList.join("")}</ul>`);
        currentList = [];
        inList = false;
      }
      processedLines.push(`<p>${line}</p>`);
    }
  }

  // Close any remaining list
  if (inList && currentList.length > 0) {
    processedLines.push(`<ul>${currentList.join("")}</ul>`);
  }

  // Join and clean up
  formatted = processedLines.join("");

  // Remove empty paragraphs and fix spacing
  formatted = formatted.replace(/<p><\/p>/g, "");
  formatted = formatted.replace(/<\/ul><ul>/g, ""); // Merge adjacent lists

  return formatted;
};

// Helper function to format script content as rich text
const formatScriptAsRichText = (content: string): string => {
  // Convert plain text to rich text format with proper HTML tags
  let formatted = content.trim();

  // First, handle markdown-style formatting if present
  formatted = formatted.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  formatted = formatted.replace(/\*([^*]+)\*/g, "<em>$1</em>");

  // Split content into sections by double line breaks
  const sections = formatted.split(/\n\s*\n/);
  const formattedSections = sections
    .map((section) => {
      const trimmedSection = section.trim();
      if (!trimmedSection) return "";

      // Check if this is a section header (ends with colon, all caps, or starts with numbers/bullets)
      if (
        trimmedSection.match(
          /^(Hook|Introduction|Main Content|Conclusion|Call.to.Action|CTA):/i,
        ) ||
        trimmedSection.match(/^(HOOK|INTRODUCTION|MAIN|CONCLUSION|CTA):/i) ||
        trimmedSection.match(/^\d+\.\s*[A-Z]/)
      ) {
        return `<h3><strong>${trimmedSection}</strong></h3>`;
      }

      // Handle bullet points or numbered lists
      if (trimmedSection.includes("\n- ") || trimmedSection.includes("\n• ")) {
        const lines = trimmedSection.split("\n");
        const listItems = lines
          .map((line) => {
            const trimmedLine = line.trim();
            if (trimmedLine.startsWith("- ") || trimmedLine.startsWith("• ")) {
              return `<li>${trimmedLine.substring(2)}</li>`;
            }
            return trimmedLine ? `<p>${trimmedLine}</p>` : "";
          })
          .filter(Boolean);

        if (listItems.some((item) => item.startsWith("<li>"))) {
          return `<ul>${listItems.join("")}</ul>`;
        }
      }

      // Handle regular paragraphs with line breaks
      const lines = trimmedSection
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean);
      if (lines.length === 1) {
        return `<p>${lines[0]}</p>`;
      } else if (lines.length > 1) {
        return `<p>${lines.join("<br>")}</p>`;
      }

      return `<p>${trimmedSection}</p>`;
    })
    .filter(Boolean);

  // Join all sections
  formatted = formattedSections.join("");

  // Clean up any issues
  formatted = formatted.replace(/<p><\/p>/g, "");
  formatted = formatted.replace(/<br><br>/g, "<br>");
  formatted = formatted.replace(/(<\/h3>)(<p>)/g, "$1\n$2");
  formatted = formatted.replace(/(<\/p>)(<h3>)/g, "$1\n$2");
  formatted = formatted.replace(/(<\/ul>)(<p>)/g, "$1\n$2");
  formatted = formatted.replace(/(<\/p>)(<ul>)/g, "$1\n$2");

  return formatted;
};

// Action to generate script for liked hook (similar to existing script generation)
// Internal action to auto-generate script when hook is liked
export const exp__autoGenerateHookScript = internalAction({
  args: {
    hookId: v.id("exp__likedHooks"),
    creatorId: v.id("exp__creatorProfile"),
    hookText: v.string(),
  },
  handler: async (ctx, args) => {
    try {
      // Generate the script using the existing hook script generation logic
      const scriptContent = await ctx.runAction(
        api.generate.exp__generateHookScript,
        {
          creatorId: args.creatorId,
          hookText: args.hookText,
          // No previousOutline for auto-generation since it's the first generation
        },
      );

      // Format the script content as rich text with proper HTML formatting
      const formattedScript = formatScriptAsRichText(scriptContent);

      // Save the script to the hook
      await ctx.runMutation(api.exp__creatorInsights.exp__saveHookScript, {
        creatorId: args.creatorId,
        hookText: args.hookText,
        scriptContent: formattedScript,
      });
    } catch (error) {
      console.error("Error auto-generating script:", error);
      // Don't throw error to avoid disrupting the hook liking process
    }
  },
});

export const exp__generateHookScript = action({
  args: {
    creatorId: v.id("exp__creatorProfile"),
    hookText: v.string(),
    guidance: v.optional(v.string()),
    previousOutline: v.optional(v.string()),
  },
  handler: async (ctx, args): Promise<string> => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("User not authenticated");
    }

    // Rate limiting: 150 hook script generations per hour per user
    try {
      await rateLimiter.limit(ctx, "generateHookScript", {
        key: userId,
        throws: true,
      });
    } catch (error) {
      if (error instanceof ConvexError && error.data?.kind === "RateLimited") {
        const retryAfter = new Date(Date.now() + error.data.retryAfter);
        throw new ConvexError(
          `You've reached your limit of 150 hook script generations per hour. Please try again after ${retryAfter.toLocaleTimeString()}.`,
        );
      }
      throw error;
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
      .filter(
        (video: VideoTranscript) =>
          video.transcript && video.transcript.length > 100,
      )
      .map((video: VideoTranscript) => ({
        title: video.title,
        transcript: video.transcript,
      }))
      .slice(0, 3);

    const guidanceInstruction = args.guidance
      ? `\n\nSpecific guidance: "${args.guidance}"`
      : "";

    const previousOutlineContext = args.previousOutline
      ? `\n\nPREVIOUS OUTLINE TO AVOID REPEATING:\n${args.previousOutline}\n\nIMPORTANT: Generate completely different angles, examples, and approaches. Do NOT repeat the same main points or structure from the previous outline above.`
      : "";

    const transcriptContext =
      transcripts.length > 0
        ? `\n\nCreator's Speaking Style (from recent videos):\n${transcripts.map((t: VideoTranscript) => `"${t.title}": ${t.transcript}`).join("\n\n")}`
        : "";

    const prompt = `You are an expert content strategist creating a quick-reference outline for short-form video content.

  Creator: ${creatorProfile.name}
  Hook: "${args.hookText}"

  ${transcriptContext}${previousOutlineContext}

  Create a scannable content outline that helps ${creatorProfile.name} quickly reference what to say next while filming. Focus on brevity, clarity, and flow.

  EXAMPLE OUTLINE FORMAT:

  <h3>🎯 Hook</h3>

  <ul>
  <li>"${args.hookText}"</li>
  </ul>


  <h3>💡 Main Points</h3>

  <ul>
  <li><strong>First insight:</strong> Share core tip</li>

  <li><strong>Supporting detail:</strong> Give specific example</li>

  <li><strong>Personal angle:</strong> Your experience with this</li>

  <li><strong>Key takeaway:</strong> Why this matters</li>
  </ul>


  <h3>🔥 Close & Engage</h3>

  <ul>
  <li>Summarize the main benefit</li>

  <li>Ask: "What's your experience with this?"</li>

  <li>Call to action: "Try this and let me know"</li>
  </ul>

  OUTLINE REQUIREMENTS:
  - Short, actionable bullet points (3-8 words each)
  - NO stage directions or delivery tips
  - NO time stamps or pacing notes
  - Use double line breaks between ALL sections and bullets
  - Focus on WHAT to say, not HOW to say it
  - Include 2-3 main points maximum
  - Make transitions smooth and natural
  - Match ${creatorProfile.name}'s typical voice and topics
  ${args.previousOutline ? "- CRITICAL: Generate completely different angles, examples, and talking points than the previous outline" : ""}
  ${args.previousOutline ? "- Explore alternative perspectives, different benefits, or contrasting approaches to the same hook" : ""}
  ${args.previousOutline ? "- Use fresh examples, different emotional angles, or new supporting evidence" : ""}

  FORMATTING RULES:
  - Use <h3> for section headers with emojis
  - Use <ul> and <li> for all bullet points
  - Use <strong> for emphasis on key concepts
  - Add double line breaks between sections: </ul>\n\n<h3>
  - Keep bullets short and actionable
  - No delivery directions or staging notes

  ${guidanceInstruction}

  Create a clean, scannable outline with proper spacing that ${creatorProfile.name} can quickly glance at while filming to stay on track. Output clean HTML with proper line breaks between sections.`;

    const scriptContent = await generateWithAI({
      prompt,
    });

    if (!scriptContent) {
      throw new ConvexError("Failed to generate script. Please try again.");
    }

    return scriptContent;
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
  - NEVER truncate or cut off your analysis
  - Use simple, clear language like you're talking to a middle schooler
  - Write in second person ("you" instead of "the creator")
  - For content style and audience analysis, provide detailed bullet points instead of paragraphs
  - Each bullet point should be clear, concise and complete
  - Aim for 4-6 bullet points for each analysis section

  ANALYSIS REQUIREMENTS:

  1. Content Niche: Identify the primary content categories/niches based on video topics and style. Return as an ARRAY of strings (Maximum 2). Example: ["Personal Development", "Psychology"]

  2. Top Content Topics: List most prominent topics/themes covered in their content as an ARRAY of strings (Maximum 5). Example: ["Mental Health", "Success Tips", "Relationships", "Self-Improvement", "Mindset"]

  3. Content Style Analysis: Provide 4-6 detailed bullet points covering:
  - How you structure your videos
  - Your presentation style
  - Your video quality and setup
  - How you tell stories
  - What makes your content unique
  - How you build trust with viewers
  - Your pacing and energy
  IMPORTANT: Use "you" and simple language. Each bullet point should be a complete thought.

  4. Audience Analysis: Provide 4-6 detailed bullet points covering:
  - What your viewers commonly ask about
  - What problems they're dealing with
  - Who your typical viewer is
  - How they engage with your content
  - What your community is like
  - How much they already know about your topics
  - What content gets them most excited
  IMPORTANT: Use "you" and simple language. Each bullet point should be a complete thought.

  Here is the creator data:

  Creator Profile:
  ${JSON.stringify(creatorProfile, null, 2)}

  Recent Videos:
  ${JSON.stringify(creatorVideos, null, 2)}`;

    console.log("Prompt", prompt);

    const schema = {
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
          type: "array",
          description:
            "Array of 6-8 detailed bullet points analyzing content creation style using simple language and 'you'. Each bullet point should be a complete thought.",
          items: { type: "string" },
          minItems: 4,
          maxItems: 6,
        },
        audienceAnalysis: {
          type: "array",
          description:
            "Array of 6-8 detailed bullet points analyzing the audience using simple language and 'you'. Each bullet point should be a complete thought.",
          items: { type: "string" },
          minItems: 4,
          maxItems: 6,
        },
      },
      required: [
        "contentNiche",
        "topContentTopics",
        "contentStyle",
        "audienceAnalysis",
      ],
      additionalProperties: false,
    };

    const content = await generateWithAI({
      prompt,
      schema,
    });

    console.log("Response", content);

    let insights;
    try {
      if (typeof content !== "string") {
        throw new Error("Response content is not a string");
      }

      // Direct parsing - the response is guaranteed to match our schema
      insights = JSON.parse(content) as {
        contentNiche: string[];
        topContentTopics: string[];
        contentStyle: string[];
        audienceAnalysis: string[];
      };

      // Validate that we have enough bullet points
      if (insights.contentStyle.length < 6) {
        console.warn(
          "Content style analysis has too few bullet points:",
          insights.contentStyle.length,
        );
      }

      if (insights.audienceAnalysis.length < 6) {
        console.warn(
          "Audience analysis has too few bullet points:",
          insights.audienceAnalysis.length,
        );
      }
    } catch (error) {
      console.error("Failed to parse insights:", error);
      console.error("Raw content:", content);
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
          contentStyle: insights.contentStyle.join("\n• "),
          audienceAnalysis: insights.audienceAnalysis.join("\n• "),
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
      topic: string;
    }>;
  }> => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("User not authenticated");
    }

    // Rate limiting: 100 hook generations per hour per user
    try {
      await rateLimiter.limit(ctx, "generateHooks", {
        key: userId,
        throws: true,
      });
    } catch (error) {
      if (error instanceof ConvexError && error.data?.kind === "RateLimited") {
        const retryAfter = new Date(Date.now() + error.data.retryAfter);
        throw new ConvexError(
          `You've reached your limit of 100 hook generations per hour. Please try again after ${retryAfter.toLocaleTimeString()}.`,
        );
      }
      throw error;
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

    const creatorVideos = await ctx.runQuery(
      internal.exp__creatorInsights.exp__getAllCreatorVideos,
      {
        creatorId: args.creatorId,
      },
    );

    if (!creatorVideos) {
      throw new ConvexError("Creator videos not found");
    }

    // Get transcripts for style analysis - focus on most successful videos
    const transcripts = creatorVideos
      .filter(
        (video: VideoTranscript) =>
          video.transcript && video.transcript.length > 100,
      )
      .map((video: VideoTranscript) => ({
        title: video.title,
        transcript: video.transcript,
        views: video.views,
      }))
      .sort(
        (a: VideoTranscript, b: VideoTranscript) =>
          (b.views || 0) - (a.views || 0),
      ) // Sort by views, highest first
      .slice(0, 5); // Take top 5 most successful videos for better pattern analysis

    // Get previously liked hooks for AI learning
    const likedHooks = await ctx.runQuery(
      api.exp__creatorInsights.exp__getLikedHooks,
      {
        creatorId: args.creatorId,
        limit: 50, // Get up to 50 most recent liked hooks
      },
    );

    const prompt = `
You are a viral content strategist. Your job is to generate 10 opening hooks for ${creatorProfile.name}.
Each hook is the exact first sentence they say when they hit record.

CREATOR PROFILE

Name: ${creatorProfile.name}
Niche: ${creatorProfile.contentNiche?.join(", ")}
Top Topics: ${creatorProfile.topContentTopics?.join(", ")}
Style: ${creatorProfile.contentStyle}
Audience: ${creatorProfile.audienceAnalysis}

REFERENCE MATERIALS
${
  transcripts.length > 0
    ? `**ACTUAL VIDEO OPENINGS:** ${transcripts
        .map(
          (t: VideoTranscript, i: number) =>
            `Video ${i + 1}: "${t.title}" → Opening: ${t.transcript?.slice(0, 150)}...`,
        )
        .join("\n")}`
    : ""
}

${
  likedHooks.length > 0
    ? `**HOOKS THEY'VE LIKED (DO NOT COPY — ONLY STUDY PATTERNS):** ${likedHooks
        .map((h: LikedHook, i: number) => `${i + 1}. "${h.hookText}"`)
        .join("\n")}`
    : ""
}

Analyze these for:

- Format (listicle, question, bold statement, storytelling, etc.)
- Tone & energy level
- Use of numbers, controversy, curiosity gaps, emotional triggers
- Their preferred sentence length and rhythm

${args.direction ? `**DIRECTION / FOCUS AREA:** "${args.direction}"` : ""}

EXAMPLE OF GOOD HOOK FORMATS — STUDY THESE EXAMPLES (DO NOT COPY)

Listicle hooks:

- "3 mistakes you're making every morning without realizing it."
- "Here are 5 tools I can't live without as a creator."
- "These 2 habits will double your energy this week."

Question hooks:

- "Ever wonder why most people fail at saving money?"
- "Do you know the biggest lie in fitness right now?"
- "What if I told you this tiny change could save you hours a day?"

Bold statement hooks:

- "Everything you've been told about productivity is wrong."
- "The #1 piece of career advice you should ignore immediately."
- "This is why 99% of diets don't actually work."

Storytelling hooks:

- "Last year, I made a huge mistake that almost ruined my business."
- "I used to think I was doing everything right—until this happened."
- "Here's how a $20 decision completely changed my life."

CRITICAL FORMAT RULES

1. Identify the dominant hook structure(s) from their transcripts and liked hooks.
	- If they mostly use listicles, only generate listicle hooks.
	- If they mix styles, match that mix proportionally.
2. Hooks must sound indistinguishable from how ${creatorProfile.name} naturally speaks.
3. Every hook must be original. Never reuse or lightly reword a liked hook.

OUTPUT REQUIREMENTS (highest → lowest priority)
1. Format fidelity — Must fit the creator's real style.
2. Authenticity — Hooks must feel like ${creatorProfile.name} actually said them.
3. Originality — Fresh ideas, not copies or rephrasings.
4. Brevity — One sentence, max 10–15 words.
5. Curiosity — Create intrigue, never give away the full answer.
6. Variety — 10 hooks, each covering a different angle or topic.

FINAL TASK

Generate 10 hooks that:
1. Match the creator's dominant hook formats
2. Are written in their authentic voice
3. Are completely original, fresh, and curiosity-driven`;

    const schema = {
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
                  "The actual hook text - must be exactly ONE sentence, maximum 15-20 words, complete and engaging. This should be the LITERAL FIRST SENTENCE the creator says when they start recording their video, not an abstract concept. MUST be completely original and not a copy of any previously liked hooks.",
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
              topic: {
                type: "string",
                description:
                  "The content topic/niche this hook belongs to, selected from the creator's topContentTopics or contentNiche. Must be one of the existing topics from the creator's profile.",
              },
            },
            required: [
              "text",
              "category",
              "reasoning",
              "potentialPaths",
              "topic",
            ],
          },
          minItems: 10,
          maxItems: 10,
        },
      },
      required: ["hooks"],
      additionalProperties: false,
    };

    const content = await generateWithAI({
      prompt,
      schema,
    });

    console.log("Response", content);

    try {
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
          topic: string;
        }>;
      };
    } catch (error) {
      console.error("Failed to parse hooks:", error);
      console.error("Raw content:", content);
      throw new ConvexError("Failed to parse AI response. Please try again.");
    }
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
      topic: string;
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
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("User not authenticated");
    }

    // Rate limiting: 50 search-powered hook generations per hour per user
    try {
      await rateLimiter.limit(ctx, "generateHooksWithSearch", {
        key: userId,
        throws: true,
      });
    } catch (error) {
      if (error instanceof ConvexError && error.data?.kind === "RateLimited") {
        const retryAfter = new Date(Date.now() + error.data.retryAfter);
        throw new ConvexError(
          `You've reached your limit of 50 search-powered hook generations per hour. Please try again after ${retryAfter.toLocaleTimeString()}.`,
        );
      }
      throw error;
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
      .filter(
        (video: VideoTranscript) =>
          video.transcript && video.transcript.length > 100,
      )
      .map((video: VideoTranscript) => ({
        title: video.title,
        transcript: video.transcript,
        views: video.views,
      }))
      .sort(
        (a: VideoTranscript, b: VideoTranscript) =>
          (b.views || 0) - (a.views || 0),
      ) // Sort by views, highest first
      .slice(0, 5); // Use top 5 most viewed videos with transcripts for better pattern analysis

    // Get previously liked hooks for AI learning
    const likedHooks = await ctx.runQuery(
      api.exp__creatorInsights.exp__getLikedHooks,
      {
        creatorId: args.creatorId,
        limit: 20, // Get up to 20 most recent liked hooks
      },
    );

    const prompt = `You are an expert copywriter creating viral opening lines for ${creatorProfile.name}. Use Google Search to find current facts about "${args.direction}".

  Generate 10 hooks that are the EXACT FIRST SENTENCE this creator says when they hit record.

  CREATOR PROFILE:
  - Name: ${creatorProfile.name}
  - Niche: ${creatorProfile.contentNiche?.join(", ")}
  - Top Topics: ${creatorProfile.topContentTopics?.join(", ")}
  - Style: ${creatorProfile.contentStyle}
  - Audience: ${creatorProfile.audienceAnalysis}

  ${
    transcripts.length > 0
      ? `🎯 CRITICAL: ANALYZE THEIR ACTUAL VIDEO PATTERNS (Most Important Section):

  Study these ${transcripts.length} most successful videos and identify their EXACT patterns:
  ${transcripts
    .map(
      (t: VideoTranscript, index: number) => `

  📹 Video ${index + 1} (${t.views?.toLocaleString() || "Unknown"} views): "${t.title}"
  Full Opening: ${t.transcript?.slice(0, 400)}...

  `,
    )
    .join("")}

  🔍 PATTERN ANALYSIS REQUIREMENTS:
  1. What specific words/phrases does ${creatorProfile.name} ALWAYS use to start videos?
  2. Do they follow a consistent structure? (question → statement, story → lesson, etc.)
  3. What's their signature speaking rhythm and tone?
  4. How do they create curiosity? (specific patterns, not generic advice)
  5. What topics do their HIGHEST-PERFORMING videos focus on?
  6. Do they use specific formatting? (lists, numbers, comparisons, etc.)

  ⚠️ CRITICAL RULE: The hooks you generate MUST sound like ${creatorProfile.name} actually recorded them. Use their exact vocabulary, sentence structure, and opening patterns from the transcripts above.`
      : ""
  }

  ${
    likedHooks.length > 0
      ? `🎯 HOOKS THEY'VE LIKED (LEARN PATTERNS - DO NOT COPY):
  ${likedHooks
    .slice(0, 5)
    .map((hook: LikedHook, index: number) => `${index + 1}. "${hook.hookText}"`)
    .join("\n")}

  PATTERN ANALYSIS ONLY: Study the style, tone, and structure patterns above. Generate completely new hooks with similar energy/format but entirely different content. NEVER copy or slightly modify these hooks.`
      : ""
  }

  TOPIC FOCUS: "${args.direction}"
  Search for current facts, trends, and recent developments about this topic. Use real information but keep it mysterious.

  🎯 HOOK REQUIREMENTS (IN ORDER OF IMPORTANCE):

  1. 🔥 CREATOR AUTHENTICITY (HIGHEST PRIORITY):
  • Sound EXACTLY like ${creatorProfile.name} would naturally say it
  • Use their specific vocabulary and speech patterns from the transcripts
  • Match their proven successful video opening structures
  • Mirror their tone, rhythm, and style from high-performing content

  2. 📏 FORMAT REQUIREMENTS:
  • ONE sentence only (10-15 words max)
  • Create MYSTERY - hint at facts but never reveal them
  • Sound like natural speech
  • Use current information found through search
  • Make viewers desperate to keep watching
  • Focus on their specific niche
  • Each hook must be assigned to one of their content topics: ${creatorProfile.topContentTopics?.join(", ") || creatorProfile.contentNiche?.join(", ") || "General"}

  MYSTERY EXAMPLES:
  ✅ "This shocking study about sleep just changed everything I thought I knew"
  ✅ "Something happened last week that proves everything about money is wrong"
  ✅ "Scientists just discovered why your brain sabotages you every morning"

  ❌ Don't reveal facts: "Recent studies show 73% of people sleep poorly due to stress"
  ❌ Don't be too long: "What if I told you there's new research that shows..."

  🎬 FINAL INSTRUCTION:
  Search for real facts about "${args.direction}" then create hooks using ${creatorProfile.name}'s authentic voice and patterns. Before generating each hook, ask yourself: "Does this sound like something ${creatorProfile.name} would actually say based on their transcripts above?" If not, rewrite it using their authentic voice and patterns.

  ${
    likedHooks.length > 0
      ? `ORIGINALITY VERIFICATION: After generating each hook, verify it is NOT a copy or close paraphrase of any liked hook listed above. Each hook must be completely original content that only draws inspiration from the patterns.`
      : ""
  }

  Generate hooks that are indistinguishable from ${creatorProfile.name}'s actual video openings, enhanced with current factual information.

  RESPONSE FORMAT: Return valid JSON only:
  {
	"hooks": [
	  {
		"text": "One sentence hook (10-15 words max)",
		"category": "Hook type",
		"reasoning": "Why this would work with factual basis",
		"potentialPaths": ["3-4 follow-up directions"]
	  }
	]
  }`;

    const searchResult = await generateWithSearchAI({
      prompt,
      useSearch: true,
    });

    console.log("Search-powered response", searchResult);

    let cleanContent = "";
    try {
      const content = searchResult.content;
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
          topic: string;
        }>;
      };

      // Use the sources from our search result
      const searchQueries = searchResult.searchQueries || [];
      const sources = searchResult.sources || [];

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
      console.error("Raw content:", searchResult.content || "undefined");
      console.error("Cleaned content:", cleanContent);
      console.error(
        "JSON start index:",
        (searchResult.content || "").indexOf("{"),
      );
      console.error(
        "JSON end index:",
        (searchResult.content || "").lastIndexOf("}"),
      );
      throw new ConvexError("Failed to parse AI response. Please try again.");
    }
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
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("User not authenticated");
    }

    // Rate limiting: 100 hook variations per hour per user
    try {
      await rateLimiter.limit(ctx, "generateHookVariations", {
        key: userId,
        throws: true,
      });
    } catch (error) {
      if (error instanceof ConvexError && error.data?.kind === "RateLimited") {
        const retryAfter = new Date(Date.now() + error.data.retryAfter);
        throw new ConvexError(
          `You've reached your limit of 100 hook variations per hour. Please try again after ${retryAfter.toLocaleTimeString()}.`,
        );
      }
      throw error;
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

    const creatorVideos = await ctx.runQuery(
      internal.exp__creatorInsights.exp__getAllCreatorVideos,
      {
        creatorId: args.creatorId,
      },
    );

    // Get transcripts for style analysis
    const transcripts = creatorVideos
      .filter(
        (video: VideoTranscript) =>
          video.transcript && video.transcript.length > 100,
      )
      .map((video: VideoTranscript) => ({
        title: video.title,
        transcript: video.transcript,
        views: video.views,
      }))
      .sort(
        (a: VideoTranscript, b: VideoTranscript) =>
          (b.views || 0) - (a.views || 0),
      )
      .slice(0, 3);

    const variationPrompts = {
      variations: `Rewrite this hook 5 different ways using different words but keeping the same meaning and mystery:

  Original: "${args.originalHook.text}"

  Same concept, different wording. Keep it mysterious and under 15 words.`,

      same_topic: `Create 5 hooks about the same topic but using different structures:

  Original: "${args.originalHook.text}"

  Same topic, different approaches: questions, stories, statements, controversies, etc.`,

      same_structure: `Use the exact same sentence pattern but apply it to different ${creatorProfile.contentNiche?.join(", ")} topics:

  Original: "${args.originalHook.text}"

  Keep the same structure, change the topic. Stay in their niche: ${creatorProfile.topContentTopics?.join(", ")}`,
    };

    const prompt = `Create hook variations for ${creatorProfile.name} (${creatorProfile.contentNiche?.join(", ")} creator).

  ${variationPrompts[args.variationType]}

  ${
    transcripts.length > 0
      ? `Their speaking style:
  ${transcripts
    .map(
      (t, index) =>
        `Video ${index + 1}: "${t.title}" - Opening: ${t.transcript?.slice(0, 150)}...`,
    )
    .join("\n")}`
      : ""
  }

  ${args.guidance ? `Note: ${args.guidance}` : ""}

  Requirements:
  • 10-15 words max per hook
  • Sound exactly like them speaking
  • Create mystery and intrigue
  • One sentence only`;

    const schema = {
      type: "object",
      properties: {
        hooks: {
          type: "array",
          description: "Array of 5 hook variations",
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
          minItems: 5,
          maxItems: 5,
        },
      },
      required: ["hooks"],
      additionalProperties: false,
    };

    const content = await generateWithAI({
      prompt,
      schema,
    });

    try {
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
      console.error("Raw content:", content);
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
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("User not authenticated");
    }

    // Rate limiting: 200 section rewrites per hour per user
    try {
      await rateLimiter.limit(ctx, "rewriteSection", {
        key: userId,
        throws: true,
      });
    } catch (error) {
      if (error instanceof ConvexError && error.data?.kind === "RateLimited") {
        const retryAfter = new Date(Date.now() + error.data.retryAfter);
        throw new ConvexError(
          `You've reached your limit of 200 section rewrites per hour. Please try again after ${retryAfter.toLocaleTimeString()}.`,
        );
      }
      throw error;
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
      .filter(
        (video: VideoTranscript) =>
          video.transcript && video.transcript.length > 100,
      )
      .map((video: VideoTranscript) => ({
        title: video.title,
        transcript: video.transcript,
      }))
      .slice(0, 3); // Use up to 3 most recent videos

    const transcriptContext =
      transcripts.length > 0
        ? `\n\nCreator's Speaking Style (from recent videos):\n${transcripts.map((t: VideoTranscript) => `"${t.title}": ${t.transcript}`).join("\n\n")}`
        : "";

    const prompt = `You are an expert short-form video content writer helping ${creatorProfile.name} improve their video outline.

  Context: This is a content outline for a short-form video (TikTok/YouTube Shorts/Instagram Reels). The outline helps the creator know what to say while filming, with quick reference points and talking points.

  Creator: ${creatorProfile.name}
  ${transcriptContext}

  FULL VIDEO OUTLINE CONTEXT:
  "${args.fullSectionContent}"

  SELECTED SECTION TO REWRITE:
  "${args.originalText}"

  ${
    args.guidance
      ? `USER'S SPECIFIC INSTRUCTIONS: "${args.guidance}"

  TASK: Rewrite the selected section according to the user's specific instructions above, while preserving the exact formatting structure.`
      : `TASK: Rewrite the selected section to improve it while preserving the exact formatting structure.`
  }

  CONTEXT GUIDELINES (only apply if relevant to user's instructions):
  - This is for short-form video content, so keep language appropriate for that format
  - Maintain the creator's authentic voice and style
  - Ensure content flows well with the rest of the outline

  FORMATTING RULES:
  1. Keep ALL formatting exactly as it appears (bullet points, headers, emojis, bold text)
  2. Preserve line breaks and spacing
  3. If there are bullet points (• or -), keep them
  4. If there are headers with emojis (like 💡 Insight #1:), keep them identical
  5. If there are labels (like "Reframe:", "Example:", "Personal:", "Takeaway:"), keep the labels but rewrite what follows
  6. Use **text** for bold formatting where the original had bold text
  7. Maintain the same number of lines and sections

  Return ONLY the rewritten selected section with perfect formatting preservation.`;

    const rewrittenText = await generateWithAI({
      prompt,
    });

    if (!rewrittenText) {
      throw new ConvexError(
        "Failed to generate rewritten text. Please try again.",
      );
    }

    // Format the rewritten text as rich text with proper HTML formatting
    const formattedRewrittenText = formatRewrittenTextAsRichText(rewrittenText);

    return formattedRewrittenText;
  },
});
