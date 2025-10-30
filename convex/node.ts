"use node";

import FirecrawlApp, { ScrapeResponse } from "@mendable/firecrawl-js";
import {
  GoogleGenAI,
  Type,
  createPartFromUri,
  createUserContent,
} from "@google/genai";
import { api, internal } from "./_generated/api";

import { ApifyClient } from "apify-client";
import { ConvexError } from "convex/values";
import { internalAction } from "./_generated/server";
import { v } from "convex/values";

export const rerun_ai_review_for_campaign_videos = internalAction({
  args: {
    campaignId: v.id("campaigns"),
  },
  handler: async (ctx, args) => {
    const videos = await ctx.runQuery(internal.videos.getVideosByCampaignId, {
      campaignId: args.campaignId,
    });

    let delayMs = 0;
    for (const video of videos) {
      if (video.status === "ai_reviewing") {
        await ctx.scheduler.runAfter(delayMs, internal.node.ai_reviewVideo, {
          url: video.url,
          creatorId: video.creatorId,
        });
        delayMs += 180000; // Add 3 minutes delay for each subsequent video
      }
    }
  },
});

// Helper function to get video comments content
const getVideoComments = async (url: string) => {
  const platform = url.includes("instagram")
    ? "instagram"
    : url.includes("tiktok")
      ? "tiktok"
      : url.includes("youtube")
        ? "youtube"
        : null;

  if (!platform) return null;

  const APIFY_API_KEY = process.env.APIFY_API_KEY;
  if (!APIFY_API_KEY) {
    console.warn("APIFY_API_KEY is not set, cannot fetch comments");
    return null;
  }

  const client = new ApifyClient({
    token: APIFY_API_KEY,
  });

  try {
    if (platform === "youtube") {
      // Extract video ID from YouTube URL
      const videoId = url.match(
        /(?:youtube\.com\/watch\?v=|youtu\.be\/)([^&\n?#]+)/,
      )?.[1];
      if (!videoId) return null;

      const commentsResponse = await fetch(
        `https://www.googleapis.com/youtube/v3/commentThreads?key=${process.env.YOUTUBE_API_KEY}&videoId=${videoId}&part=snippet,id&maxResults=50`,
      );

      if (!commentsResponse.ok) {
        console.warn("Failed to fetch YouTube comments");
        return null;
      }

      const commentsData = await commentsResponse.json();
      return commentsData.items.map(
        (item: {
          snippet: {
            topLevelComment: {
              snippet: {
                textDisplay: string;
                authorDisplayName: string;
                likeCount?: number;
              };
            };
            totalReplyCount?: number;
          };
        }) => ({
          text: item.snippet.topLevelComment.snippet.textDisplay,
          author: item.snippet.topLevelComment.snippet.authorDisplayName,
          likeCount: item.snippet.topLevelComment.snippet.likeCount || 0,
          replyCount: item.snippet.totalReplyCount || 0,
        }),
      );
    } else if (platform === "instagram") {
      // Extract post ID from Instagram URL - format: https://www.instagram.com/p/POST_ID/
      const postId = url.match(/\/p\/([^/]+)/)?.[1];
      if (!postId) {
        console.warn("Could not extract post ID from Instagram URL");
        return null;
      }

      const input = {
        startUrls: [url],
        postIds: [postId],
        maxItems: 200,
        customMapFunction: (object: Record<string, unknown>) => ({ ...object }),
      };

      const run = await client.actor("RA9pXL2RPtBbFamco").call(input);
      const { items } = await client.dataset(run.defaultDatasetId).listItems();

      return items.map(
        (item: {
          text?: string;
          ownerUsername?: string;
          likesCount?: number;
        }) => ({
          text: item.text || "",
          author: item.ownerUsername || "Unknown",
          likeCount: item.likesCount || 0,
          replyCount: 0, // Instagram API through Apify doesn't provide reply counts
        }),
      );
    } else if (platform === "tiktok") {
      const input = {
        startUrls: [url],
        includeReplies: false,
        maxItems: 200,
        customMapFunction: (object: Record<string, unknown>) => ({ ...object }),
      };

      const run = await client.actor("XomSRf7d0qf3mVj1y").call(input);
      const { items } = await client.dataset(run.defaultDatasetId).listItems();

      return items.map(
        (item: {
          text?: string;
          authorName?: string;
          diggCount?: number;
          replyCount?: number;
        }) => ({
          text: item.text || "",
          author: item.authorName || "Unknown",
          likeCount: item.diggCount || 0,
          replyCount: item.replyCount || 0,
        }),
      );
    }
  } catch (error) {
    console.warn(`Error fetching ${platform} comments:`, error);
    return null;
  }

  return null;
};

export const ai_reviewVideo = internalAction({
  args: {
    url: v.string(),
    creatorId: v.id("creators"),
  },
  handler: async (ctx, args) => {
    const existingVideo = await ctx.runQuery(
      internal.videos.getCreatorVideoInternal,
      {
        url: args.url,
        creatorId: args.creatorId,
      },
    );

    if (!existingVideo) {
      throw new ConvexError("Video not found");
    }

    const campaign = await ctx.runQuery(
      internal.campaigns.getCampaignByContractId,
      {
        contractId: existingVideo.contractId,
      },
    );

    if (!campaign) {
      throw new ConvexError("Campaign not found");
    }

    // Get video stats for engagement analysis
    const videoStats = await ctx.runAction(internal.socials.getVideoStats, {
      url: args.url,
      creatorId: args.creatorId,
    });

    // Get video comments content (works for YouTube, Instagram, and TikTok)
    const videoComments = await getVideoComments(args.url);

    const ai = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY || "",
    });

    let videoFile = null;

    if (existingVideo.downloadUrl) {
      videoFile = existingVideo.downloadUrl;
    } else {
      const downloadUrl = await ctx.runAction(api.socials.getDownloadUrl, {
        contractVideoId: existingVideo._id,
        url: existingVideo.url,
      });
      videoFile = downloadUrl;
    }

    if (videoFile) {
      // Download the video from the URL first
      const response = await fetch(videoFile);
      if (!response.ok) {
        throw new ConvexError(`Failed to download video: ${response.status}`);
      }

      const videoBuffer = await response.arrayBuffer();
      const videoBlob = new Blob([videoBuffer], { type: "video/mp4" });

      const myfile = await ai.files.upload({
        file: videoBlob,
        config: { mimeType: "video/mp4" },
      });

      if (!myfile.uri || !myfile.mimeType) {
        throw new ConvexError("Failed to upload file");
      }

      // Wait for the file to be processed and become ACTIVE
      let fileStatus = myfile;
      let attempts = 0;
      const maxAttempts = 30; // Wait up to 30 seconds

      if (!myfile.name) {
        throw new ConvexError("File upload did not return a valid name");
      }

      while (fileStatus.state !== "ACTIVE" && attempts < maxAttempts) {
        await new Promise((resolve) => setTimeout(resolve, 1000)); // Wait 1 second
        fileStatus = await ai.files.get({ name: myfile.name });
        attempts++;

        if (fileStatus.state === "FAILED") {
          throw new ConvexError("File processing failed");
        }
      }

      if (fileStatus.state !== "ACTIVE") {
        throw new ConvexError("File processing timed out");
      }

      // Build engagement analysis section
      let engagementAnalysis = "";
      if (videoStats) {
        engagementAnalysis = `

ENGAGEMENT ANALYSIS:
Video Stats:
- Views: ${videoStats.views}
- Likes: ${videoStats.likes}
- Comments: ${videoStats.comments}
- Platform: ${videoStats.platform}
${videoStats.shares ? `- Shares: ${videoStats.shares}` : ""}
${videoStats.bookmarks ? `- Bookmarks: ${videoStats.bookmarks}` : ""}

Engagement Ratios:
- Like-to-view ratio: ${((videoStats.likes / videoStats.views) * 100).toFixed(2)}%
- Comment-to-view ratio: ${((videoStats.comments / videoStats.views) * 100).toFixed(2)}%
- Like-to-comment ratio: ${videoStats.comments > 0 ? (videoStats.likes / videoStats.comments).toFixed(1) : "N/A"}:1

${
  videoComments && videoComments.length > 0
    ? `
Comments Analysis (showing ${videoComments.length} comments):
${videoComments.map((comment: { text: string; author: string; likeCount: number; replyCount: number }, i: number) => `${i + 1}. "${comment.text}" (by ${comment.author}, ${comment.likeCount} likes, ${comment.replyCount} replies)`).join("\n")}
`
    : "No comments retrieved or comments could not be fetched for analysis."
}

PLEASE ANALYZE THE ENGAGEMENT PATTERNS:
Look for signs of fake engagement such as:
- Unusually high like-to-view ratios (>10% is suspicious, >20% is very suspicious)
- Very low comment-to-view ratios with high likes (e.g., 50k views, 40k likes, but only 5 comments)
- Comments that are unrelated to the video content (generic phrases like "god is good", random emojis, etc.)
- Comments with very few or no replies (legitimate discussions usually have back-and-forth conversations)
- Comments that don't discuss the app or content shown in the video

Legitimate engagement typically shows:
- Balanced ratios (like-to-view usually 2-8%, comment-to-view 0.1-2%)
- Comments discussing the actual content, app features, or asking relevant questions
- Natural conversation threads with replies and discussions
- Comments that reference specific parts of the video or app functionality`;
      }

      const genResponse = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: createUserContent([
          createPartFromUri(myfile.uri, myfile.mimeType),
          `This video has been submitted by a creator for ${campaign.app.name} marketing campaign. ${campaign.app.name} is an app which describes itself as ${campaign.app.description}

The creator was given these instructions for what they must include in the video in order to get paid: ${campaign.validationRequirements}
${engagementAnalysis}

Based on these instructions AND the engagement analysis, please review the video and determine if the creator has met the requirements and if the engagement appears legitimate.

EVALUATION CRITERIA:
1. Content Requirements: Does the video meet all the specified requirements in the campaign instructions?
2. Engagement Legitimacy: Does the engagement pattern suggest authentic audience interaction or potential fake/botted engagement?

Additionally, analyze if the video contains any AI-generated elements (such as AI voices, faces, backgrounds, or other content). If you detect AI-generated content, include "Tag: 512" in your response. Note that the presence of AI-generated content should not affect the approval/rejection decision.

If criteria 1 and 2 are met, return "APPROVED".
If either fails, return "REJECTED" and provide a detailed reason explaining:
- Which content requirements were not met (if any)
- Whether the engagement patterns suggest fake/botted activity (if applicable)
- What the creator needs to do to fix the issues

Be thorough in your analysis of both the video content and engagement patterns.`,
        ]),
      });

      if (!genResponse.text) {
        throw new ConvexError("Failed to generate content");
      }

      // Use the new AI review workflow
      const approved = genResponse.text.includes("APPROVED");

      // Call the proper workflow mutation
      const reviewResult = await ctx.runMutation(
        internal.videoReview.aiReviewContractVideo,
        {
          videoId: existingVideo._id,
          approved,
          feedback: genResponse.text,
        },
      );

      try {
        const creator = await ctx.runQuery(
          internal.creators.getCreatorInternalByCreatorId,
          {
            creatorId: existingVideo.creatorId,
          },
        );

        if (!creator) {
          throw new ConvexError("Creator not found");
        }

        const creatorUser = await ctx.runQuery(internal.hooks.getUserById, {
          userId: creator.userId,
        });

        if (!creatorUser) {
          throw new ConvexError("Creator user not found");
        }

        const founders = [
          {
            user: {
              email: "pablo.simko@gmail.com",
            },
          },
        ];

        // Check if response contains tag 512 indicating AI content
        if (
          genResponse.text.includes("512") &&
          process.env.NODE_ENVIRONMENT === "production"
        ) {
          // Send email to founder about AI content detection
          await ctx.runAction(
            internal.email.templates.founderEmail.sendGenericEmail,
            {
              to: founders
                .map((founder) => founder.user.email)
                .filter((email): email is string => email !== undefined),
              subject: `AI Content Detected - Video Review for ${campaign.app.name}`,
              text: `A video submission for ${campaign.app.name} campaign has been flagged as containing AI-generated content.

			Video URL: ${existingVideo.url}
			Creator: ${creatorUser.name}

			The AI review system detected potential use of AI-generated elements in this video submission. Please review the content manually to verify.

			`,
            },
          );
        }

        // Track the AI review event in Mixpanel
        if (creatorUser.email) {
          await ctx.runAction(internal.mixpanel.trackEvent, {
            eventName: "Video AI Reviewed",
            userEmail: creatorUser.email,
            properties: {
              user_id: creator.userId,
              video_id: existingVideo._id,
              video_url: existingVideo.url,
              campaign_id: campaign._id,
              campaign_name: campaign.name,
              app_id: campaign.app._id,
              app_name: campaign.app.name,
              creator_id: existingVideo.creatorId,
              review_status: reviewResult.newStatus,
              approved: approved,
              has_ai_content: genResponse.text.includes("512"),
              team_review_required: campaign.teamVideoReviewRequired,
              video_stats: videoStats
                ? {
                    views: videoStats.views,
                    likes: videoStats.likes,
                    comments: videoStats.comments,
                    platform: videoStats.platform,
                  }
                : undefined,
            },
          });
        }
      } catch (error) {
        console.error("Error in post-review processing:", error);
      }
    } else {
      throw new ConvexError(`No video file found for video: ${args.url}`);
    }
  },
});

export const ai_evaluateCreatorApplication = internalAction({
  args: {
    applicationId: v.id("creatorApplications"),
  },
  handler: async (ctx, args) => {
    console.log("Starting AI evaluation for application:", args.applicationId);

    // Get the creator application
    const application = await ctx.runQuery(
      internal.applications.getCreatorApplicationInternal,
      {
        applicationId: args.applicationId,
      },
    );

    if (!application) {
      throw new ConvexError("Application not found");
    }

    console.log("Found application:", application._id);

    if (!application.campaignId) {
      throw new ConvexError("Application has no campaign ID");
    }

    // Get the campaign and its criteria
    const campaign = await ctx.runQuery(
      internal.campaigns.getCampaignInternal,
      {
        campaignId: application.campaignId,
      },
    );

    if (!campaign) {
      throw new ConvexError("Campaign not found");
    }

    console.log("Found campaign:", campaign._id);

    if (!campaign.creatorCriteria || campaign.creatorCriteria.length === 0) {
      throw new ConvexError("No evaluation criteria found for this campaign");
    }

    // Get the app details
    const app = await ctx.runQuery(internal.apps.getAppInternal, {
      appId: application.appId,
    });

    if (!app) {
      throw new ConvexError("App not found");
    }

    console.log("Found app:", app._id);

    // Get the creator details
    const creator = await ctx.runQuery(
      internal.creators.getCreatorInternalByCreatorId,
      {
        creatorId: application.creatorId,
      },
    );

    if (!creator) {
      throw new ConvexError("Creator not found");
    }

    console.log("Found creator:", creator._id);

    if (!application.links || application.links.length === 0) {
      throw new ConvexError("No videos found in application");
    }

    const ai = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY || "",
    });

    console.log("Initialized Google AI client");

    // Download and upload all videos to Gemini
    const uploadedFiles = [];

    for (const linkId of application.links) {
      try {
        console.log("Processing video link:", linkId);

        // Get the file URL from storage
        const fileUrl = await ctx.runQuery(internal.helpers.getFileUrl, {
          storageId: linkId,
        });

        if (!fileUrl) {
          console.warn(`Could not get URL for file ${linkId}`);
          continue;
        }

        console.log("Got file URL for:", linkId);

        // Download the video
        const response = await fetch(fileUrl);
        if (!response.ok) {
          console.warn(
            `Failed to download video ${linkId}: ${response.status}`,
          );
          continue;
        }

        console.log("Downloaded video:", linkId);

        const videoBuffer = await response.arrayBuffer();
        const videoBlob = new Blob([videoBuffer], { type: "video/mp4" });

        // Upload to Gemini
        const uploadedFile = await ai.files.upload({
          file: videoBlob,
          config: { mimeType: "video/mp4" },
        });

        console.log("Uploaded video to Gemini:", linkId);

        if (!uploadedFile.uri || !uploadedFile.mimeType || !uploadedFile.name) {
          console.warn(`Failed to upload video ${linkId} to Gemini`);
          continue;
        }

        // Wait for file processing
        let fileStatus = uploadedFile;
        let attempts = 0;
        const maxAttempts = 30;

        while (fileStatus.state !== "ACTIVE" && attempts < maxAttempts) {
          await new Promise((resolve) => setTimeout(resolve, 1000));
          if (uploadedFile.name) {
            fileStatus = await ai.files.get({ name: uploadedFile.name });
          } else {
            break;
          }
          attempts++;

          if (fileStatus.state === "FAILED") {
            console.warn(`File processing failed for ${linkId}`);
            break;
          }
        }

        if (fileStatus.state === "ACTIVE") {
          uploadedFiles.push(uploadedFile);
          console.log("Successfully processed video:", linkId);
        }
      } catch (error) {
        console.warn(`Error processing video ${linkId}:`, error);
      }
    }

    if (uploadedFiles.length === 0) {
      throw new ConvexError("No videos could be processed");
    }

    console.log("Successfully processed", uploadedFiles.length, "videos");

    // Build the evaluation criteria text
    const criteriaText = campaign.creatorCriteria
      .map((criterion, index) => {
        const weight = criterion.weight
          ? ` (Weight: ${criterion.weight}%)`
          : "";
        return `${index + 1}. ${criterion.title}${weight}: ${criterion.description}`;
      })
      .join("\n");

    // Build the content parts for Gemini
    const contentParts = [];

    // Add all videos first
    uploadedFiles.forEach((file) => {
      if (file.uri && file.mimeType) {
        contentParts.push(createPartFromUri(file.uri, file.mimeType));
      }
    });

    // Add the evaluation prompt
    const evaluationPrompt = `You are evaluating a creator application for a marketing campaign. Please analyze the submitted videos and provide a comprehensive evaluation.

CAMPAIGN DETAILS:
- App Name: ${app.name}
- App Description: ${app.description}
- Campaign Type: ${campaign.type}
- Campaign Name: ${campaign.name}
${campaign.creatorBrief ? `- Creator Brief: ${campaign.creatorBrief}` : ""}

EVALUATION CRITERIA:
${criteriaText}

APPLICATION DETAILS:
- Creator Message: ${application.message || "No message provided"}
- Number of Videos Submitted: ${uploadedFiles.length}

INSTRUCTIONS:
1. Watch all ${uploadedFiles.length} submitted videos carefully
2. Evaluate the creator against each criterion listed above
3. Consider the overall quality, creativity, and fit for the campaign
4. Provide a score out of 100 (whole numbers only)
5. Give detailed notes explaining your evaluation

RESPONSE FORMAT:
Score: [Number between 0-100]
Notes: [Detailed explanation of your evaluation, covering each criterion and overall assessment. Be specific about what you observed in the videos and how it relates to each criterion.]

Please be thorough and constructive in your evaluation.`;

    contentParts.push(evaluationPrompt);

    console.log("Sending evaluation request to Gemini");

    // Generate the evaluation using Gemini 2.5
    const genResponse = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: createUserContent(contentParts),
    });

    if (!genResponse.text) {
      throw new ConvexError("Failed to generate evaluation");
    }

    console.log("Received evaluation response from Gemini");

    // Parse the response to extract score and notes
    const responseText = genResponse.text;
    const scoreMatch = responseText.match(/Score:\s*(\d+)/i);
    const notesMatch = responseText.match(/Notes:\s*([\s\S]*)/i);

    if (!scoreMatch || !notesMatch) {
      throw new ConvexError("Failed to parse evaluation response");
    }

    const score = parseInt(scoreMatch[1], 10);
    const notes = notesMatch[1].trim();

    console.log("Parsed evaluation score:", score);

    // Validate score is between 0 and 100
    if (isNaN(score) || score < 0 || score > 100) {
      throw new ConvexError("Invalid score received from AI evaluation");
    }

    // Update the application with the AI analysis
    await ctx.runMutation(
      internal.applications.updateCreatorApplicationAiAnalysis,
      {
        applicationId: args.applicationId,
        aiAnalysis: {
          score,
          notes,
        },
      },
    );

    console.log("Updated application with AI analysis");

    // Clean up uploaded files
    for (const file of uploadedFiles) {
      try {
        if (file.name) {
          await ai.files.delete({ name: file.name });
          console.log("Deleted file from Gemini:", file.name);
        }
      } catch (error) {
        const fileName = file.name ?? "unknown";
        console.warn(`Failed to delete file ${fileName}:`, error);
      }
    }

    console.log("Completed AI evaluation process");

    return { score, notes };
  },
});

export const scrape_website = internalAction({
  args: {
    websiteUrl: v.string(),
    type: v.union(v.literal("usps"), v.literal("testimonial")),
    appId: v.id("apps"),
  },
  handler: async (ctx, args) => {
    const websiteUrl = args.websiteUrl;
    const app = new FirecrawlApp({ apiKey: process.env.FIRECRAWL_API_KEY });

    // Scrape a website:
    const scrapeResult = (await app.scrapeUrl(websiteUrl, {
      formats: ["markdown"],
    })) as ScrapeResponse;

    if (!scrapeResult.success) {
      throw new Error(`Failed to scrape: ${scrapeResult.error}`);
    }

    console.log(scrapeResult.markdown);

    const ai = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY || "",
    });

    let prompt;
    if (args.type === "usps") {
      prompt = `Extract all the key pain points and problems that this product/app is trying to solve from the following website content.

Format the 'description' field as rich HTML following this example structure:

<h3>✅ Productivity & Motivation Problems</h3>
<ul>
<li>Feeling unmotivated or relying too much on willpower to get things done</li>
<li>Struggling with procrastination and task avoidance</li>
<li>Losing momentum after starting a project</li>
<li>Burning out from trying to do too much too fast</li>
<li>Starting habits but not sticking to them</li>
<li>Feeling overwhelmed by to-do lists and endless productivity hacks</li>
<li>Feeling guilty when you're not being "productive enough"</li>
<li>Not knowing where to start when faced with a big or unclear task</li>
<li>Pushing through tasks that feel joyless or meaningless</li>
</ul>

<h3>😩 Mindset & Emotional Barriers</h3>
<ul>
<li>Perfectionism: stopping you from taking action</li>
<li>Fear of failure or fear of not being "good enough"</li>
<li>Comparing yourself to others and feeling behind</li>
<li>Feeling disconnected from your purpose or why you're doing something</li>
<li>Negative self-talk around productivity ("I'm lazy," "I'm not disciplined")</li>
<li>Associating productivity with stress or self-punishment</li>
</ul>

<h3>🧠 Sustainability & Consistency</h3>
<ul>
<li>Finding it hard to keep going with good habits over time</li>
<li>Having bursts of energy followed by crashes or burnout</li>
<li>Not knowing how to bounce back when life gets busy or messy</li>
<li>Lacking emotional tools to handle dips in motivation or setbacks</li>
<li>Not enjoying the journey — just fixating on end results</li>
</ul>

<h3>💡 Creativity & Fulfillment</h3>
<ul>
<li>Losing the spark or joy in your creative or work life</li>
<li>Feeling like you should be doing something, but not wanting to</li>
<li>Working in a way that feels draining instead of energizing</li>
<li>Wanting more play, joy, and flow in your everyday routines</li>
</ul>

Use emojis in the h3 headings, group related problems together, and present each specific pain point as a clear, relatable bullet point.

Website content: ${scrapeResult.markdown}`;
    } else {
      prompt = `Extract positive testimonials from the following website content. For each testimonial, extract the person's name as the title and their full testimonial as the description.

Website content: ${scrapeResult.markdown}`;
    }

    const genResponse = await ai.models.generateContent({
      model: "gemini-2.0-flash",
      contents: createUserContent([prompt]),
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              title: {
                type: Type.STRING,
                description: "The title or name for this item",
              },
              description: {
                type: Type.STRING,
                description:
                  "The detailed description formatted as rich HTML with proper tags for headings, paragraphs, lists, and emphasis",
              },
            },
            required: ["title", "description"],
          },
        },
      },
    });

    console.log(genResponse.text);

    if (!genResponse.text) {
      throw new Error("Failed to generate content");
    }

    let additionalInfo;
    try {
      additionalInfo = JSON.parse(genResponse.text);
    } catch (e) {
      console.error("Failed to parse AI response as JSON:", e);
      throw new Error("Invalid AI response format");
    }

    // Validate the format matches our schema
    if (
      !Array.isArray(additionalInfo) ||
      !additionalInfo.every(
        (item) =>
          typeof item === "object" &&
          typeof item.title === "string" &&
          typeof item.description === "string",
      )
    ) {
      throw new Error("AI response does not match expected format");
    }

    // Add the type field to each item
    const formattedInfo = additionalInfo.map((item) => ({
      ...item,
      type: args.type,
    }));

    // Update the app with the extracted information
    await ctx.runMutation(internal.campaigns.updateAppAdditionalInfo, {
      appId: args.appId,
      additionalInfo: formattedInfo,
    });

    return formattedInfo;
  },
});

export const downloadAndSaveVideo = internalAction({
  args: {
    url: v.string(),
  },
  handler: async (ctx, args) => {
    try {
      // Add headers for better compatibility with social media platforms
      const headers = {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36",
        Accept: "video/*, */*",
        "Accept-Language": "en-US,en;q=0.9",
        Connection: "keep-alive",
      };

      // Download the video from the URL
      const response = await fetch(args.url, { headers });
      if (!response.ok) {
        throw new ConvexError(
          `Failed to download video: ${response.status} ${response.statusText}`,
        );
      }

      // Get the content type to determine file extension
      const rawContentType = response.headers.get("content-type");
      let fileExtension = ".mp4"; // default extension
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
          fileExtension = ".mp4";
          cleanContentType = "video/mp4";
        } else if (
          normalizedContentType.includes("video/quicktime") ||
          normalizedContentType.includes("mov")
        ) {
          fileExtension = ".mov";
          cleanContentType = "video/quicktime";
        } else if (
          normalizedContentType.includes("video/x-msvideo") ||
          normalizedContentType.includes("avi")
        ) {
          fileExtension = ".avi";
          cleanContentType = "video/x-msvideo";
        } else if (
          normalizedContentType.includes("video/x-matroska") ||
          normalizedContentType.includes("mkv")
        ) {
          fileExtension = ".mkv";
          cleanContentType = "video/x-matroska";
        } else if (
          normalizedContentType.includes("video/webm") ||
          normalizedContentType.includes("webm")
        ) {
          fileExtension = ".webm";
          cleanContentType = "video/webm";
        }
      } else {
        // Try to infer from URL if no content type
        const urlLower = args.url.toLowerCase();
        if (urlLower.includes(".mov")) {
          fileExtension = ".mov";
          cleanContentType = "video/quicktime";
        } else if (urlLower.includes(".avi")) {
          fileExtension = ".avi";
          cleanContentType = "video/x-msvideo";
        } else if (urlLower.includes(".mkv")) {
          fileExtension = ".mkv";
          cleanContentType = "video/x-matroska";
        } else if (urlLower.includes(".webm")) {
          fileExtension = ".webm";
          cleanContentType = "video/webm";
        }
      }

      // Convert response to buffer and create blob with clean content type
      const videoBuffer = await response.arrayBuffer();
      const videoBlob = new Blob([videoBuffer], { type: cleanContentType });

      // Generate a unique filename
      const timestamp = Date.now();
      const filename = `video_${timestamp}${fileExtension}`;

      // Store the video in Convex storage with the filename
      const storageId = await ctx.storage.store(videoBlob);

      return {
        storageId,
        filename,
        contentType: cleanContentType,
        size: videoBuffer.byteLength,
        url: args.url,
        originalContentType: rawContentType, // Keep original for debugging
      };
    } catch (error) {
      console.error("Error downloading and saving video:", error);
      throw new ConvexError(
        `Failed to download and save video: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  },
});

export const process_file = internalAction({
  args: {
    fileId: v.id("_storage"),
    type: v.union(v.literal("usps"), v.literal("testimonial")),
    appId: v.id("apps"),
  },
  handler: async (ctx, args) => {
    const ai = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY || "",
    });

    // Get the file URL from Convex storage
    const fileUrl = await ctx.storage.getUrl(args.fileId);
    if (!fileUrl) {
      throw new Error("File not found");
    }

    // Download the file
    const response = await fetch(fileUrl);
    if (!response.ok) {
      throw new Error(`Failed to download file: ${response.status}`);
    }

    const fileBuffer = await response.arrayBuffer();
    const fileBlob = new Blob([fileBuffer]);

    // Determine the correct MIME type
    const contentType = response.headers.get("content-type");
    let mimeType = contentType || "application/octet-stream";

    // For common file extensions, ensure correct MIME type
    if (!contentType) {
      // Try to infer from common patterns in the URL or default to octet-stream
      if (fileUrl.includes(".pdf")) mimeType = "application/pdf";
      else if (fileUrl.includes(".doc")) mimeType = "application/msword";
      else if (fileUrl.includes(".docx"))
        mimeType =
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
      else if (fileUrl.includes(".txt")) mimeType = "text/plain";
      else if (fileUrl.includes(".jpg") || fileUrl.includes(".jpeg"))
        mimeType = "image/jpeg";
      else if (fileUrl.includes(".png")) mimeType = "image/png";
      else if (fileUrl.includes(".gif")) mimeType = "image/gif";
      else if (fileUrl.includes(".webp")) mimeType = "image/webp";
      else if (fileUrl.includes(".mp4")) mimeType = "video/mp4";
      else if (fileUrl.includes(".mov")) mimeType = "video/quicktime";
      else if (fileUrl.includes(".avi")) mimeType = "video/x-msvideo";
      else if (fileUrl.includes(".mkv")) mimeType = "video/x-matroska";
    }

    // Upload file to Gemini
    const uploadedFile = await ai.files.upload({
      file: fileBlob,
      config: { mimeType },
    });

    if (!uploadedFile.uri || !uploadedFile.mimeType || !uploadedFile.name) {
      throw new Error("Failed to upload file to Gemini");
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
        throw new Error("File processing failed");
      }
    }

    if (fileStatus.state !== "ACTIVE") {
      throw new Error("File processing timed out");
    }

    // Determine content type for better prompts
    const isImage = mimeType.startsWith("image/");
    const isVideo = mimeType.startsWith("video/");

    let prompt;
    if (args.type === "usps") {
      const exampleFormat = `Format the 'description' field as rich HTML following this example structure:

<h3>✅ Productivity & Motivation Problems</h3>
<ul>
<li>Feeling unmotivated or relying too much on willpower to get things done</li>
<li>Struggling with procrastination and task avoidance</li>
<li>Losing momentum after starting a project</li>
<li>Burning out from trying to do too much too fast</li>
<li>Starting habits but not sticking to them</li>
<li>Feeling overwhelmed by to-do lists and endless productivity hacks</li>
<li>Feeling guilty when you're not being "productive enough"</li>
<li>Not knowing where to start when faced with a big or unclear task</li>
<li>Pushing through tasks that feel joyless or meaningless</li>
</ul>

<h3>😩 Mindset & Emotional Barriers</h3>
<ul>
<li>Perfectionism: stopping you from taking action</li>
<li>Fear of failure or fear of not being "good enough"</li>
<li>Comparing yourself to others and feeling behind</li>
<li>Feeling disconnected from your purpose or why you're doing something</li>
<li>Negative self-talk around productivity ("I'm lazy," "I'm not disciplined")</li>
<li>Associating productivity with stress or self-punishment</li>
</ul>

<h3>🧠 Sustainability & Consistency</h3>
<ul>
<li>Finding it hard to keep going with good habits over time</li>
<li>Having bursts of energy followed by crashes or burnout</li>
<li>Not knowing how to bounce back when life gets busy or messy</li>
<li>Lacking emotional tools to handle dips in motivation or setbacks</li>
<li>Not enjoying the journey — just fixating on end results</li>
</ul>

<h3>💡 Creativity & Fulfillment</h3>
<ul>
<li>Losing the spark or joy in your creative or work life</li>
<li>Feeling like you should be doing something, but not wanting to</li>
<li>Working in a way that feels draining instead of energizing</li>
<li>Wanting more play, joy, and flow in your everyday routines</li>
</ul>

Use emojis in the h3 headings, group related problems together, and present each specific pain point as a clear, relatable bullet point.`;

      if (isImage) {
        prompt = `Analyze this image and extract all the key pain points and problems that this product/app is trying to solve. Look for text, screenshots, graphics, or visual elements that indicate what problems the product addresses.

${exampleFormat}`;
      } else if (isVideo) {
        prompt = `Watch this video and extract all the key pain points and problems that this product/app is trying to solve. Listen to narration, read any text overlays, and observe demonstrations that show what problems the product addresses.

${exampleFormat}`;
      } else {
        prompt = `Extract all the key pain points and problems that this product/app is trying to solve from the following document content.

${exampleFormat}`;
      }
    } else {
      if (isImage) {
        prompt = `Analyze this image and extract positive testimonials or customer feedback. Look for testimonial quotes, review text, customer names, ratings, or any positive feedback about the product. For each testimonial found, extract the person's name as the title and their full testimonial as the description.`;
      } else if (isVideo) {
        prompt = `Watch this video and extract positive testimonials or customer feedback. Listen for customer quotes, testimonials, reviews, or positive feedback about the product. For each testimonial found, extract the person's name as the title and their full testimonial as the description.`;
      } else {
        prompt = `Extract positive testimonials from the following document content. For each testimonial, extract the person's name as the title and their full testimonial as the description.`;
      }
    }

    const genResponse = await ai.models.generateContent({
      model: "gemini-2.0-flash",
      contents: createUserContent([
        createPartFromUri(uploadedFile.uri, uploadedFile.mimeType),
        "\n\n",
        prompt,
      ]),
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              title: {
                type: Type.STRING,
                description: "The title or name for this item",
              },
              description: {
                type: Type.STRING,
                description:
                  "The detailed description formatted as rich HTML with proper tags for headings, paragraphs, lists, and emphasis",
              },
            },
            required: ["title", "description"],
          },
        },
      },
    });

    console.log(genResponse.text);

    if (!genResponse.text) {
      throw new Error("Failed to generate content");
    }

    let additionalInfo;
    try {
      additionalInfo = JSON.parse(genResponse.text);
    } catch (e) {
      console.error("Failed to parse AI response as JSON:", e);
      throw new Error("Invalid AI response format");
    }

    // Validate the format matches our schema
    if (
      !Array.isArray(additionalInfo) ||
      !additionalInfo.every(
        (item) =>
          typeof item === "object" &&
          typeof item.title === "string" &&
          typeof item.description === "string",
      )
    ) {
      throw new Error("AI response does not match expected format");
    }

    // Add the type field to each item
    const formattedInfo = additionalInfo.map((item) => ({
      ...item,
      type: args.type,
    }));

    // Clean up the uploaded files
    try {
      // Delete from Gemini
      await ai.files.delete({ name: uploadedFile.name });
    } catch (error) {
      console.warn("Failed to delete uploaded file from Gemini:", error);
    }

    try {
      // Delete from Convex storage
      await ctx.storage.delete(args.fileId);
    } catch (error) {
      console.warn("Failed to delete file from Convex storage:", error);
    }

    // Update the app with the extracted information
    await ctx.runMutation(internal.campaigns.updateAppAdditionalInfo, {
      appId: args.appId,
      additionalInfo: formattedInfo,
    });

    return formattedInfo;
  },
});

/**
 * AI Review for Video Versions/Projects
 * Called when a creator submits a video project for review
 */
export const ai_reviewVideoVersion = internalAction({
  args: {
    versionId: v.id("creatorVideoVersion"),
  },
  handler: async (ctx, args) => {
    // Get version by ID
    const versionData = await ctx.runQuery(
      internal.creator_internal_videos.getVideoVersionInternal,
      {
        versionId: args.versionId,
      },
    );

    if (!versionData) {
      throw new ConvexError("Video version not found");
    }

    const project = await ctx.runQuery(
      internal.creator_internal_videos.getVideoProjectInternal,
      {
        projectId: versionData.projectId,
      },
    );

    if (!project) {
      throw new ConvexError("Video project not found");
    }

    const contract = await ctx.runQuery(
      internal.partnerships.getPartnershipInternal,
      {
        contractId: project.contractId,
      },
    );

    if (!contract) {
      throw new ConvexError("Contract not found");
    }

    const campaign = await ctx.runQuery(
      internal.campaigns.getCampaignByContractId,
      {
        contractId: project.contractId,
      },
    );

    if (!campaign) {
      throw new ConvexError("Campaign not found");
    }

    // Get video file URL from storage
    const videoUrl = await ctx.storage.getUrl(versionData.videoStorageId);
    if (!videoUrl) {
      throw new ConvexError("Video file not found");
    }

    const ai = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY || "",
    });

    // Download and upload video to Gemini
    const response = await fetch(videoUrl);
    if (!response.ok) {
      throw new ConvexError("Failed to download video");
    }

    const videoData = await response.arrayBuffer();
    const videoBlob = new Blob([videoData], { type: "video/mp4" });

    const uploadedFile = await ai.files.upload({
      file: videoBlob,
      config: { mimeType: "video/mp4" },
    });

    if (!uploadedFile.name) {
      throw new ConvexError("File upload did not return a valid name");
    }

    // Wait for file to be processed
    let myfile = await ai.files.get({ name: uploadedFile.name });
    if (!myfile.uri) {
      throw new ConvexError("File processing did not return a valid URI");
    }
    while (myfile.state === "PROCESSING") {
      await new Promise((resolve) => setTimeout(resolve, 5000));
      myfile = await ai.files.get({ name: uploadedFile.name });
    }

    if (myfile.state !== "ACTIVE") {
      throw new ConvexError(`File processing failed: ${myfile.state}`);
    }

    // Generate review prompt
    const prompt = `This video has been submitted by a creator for ${campaign.app.name} marketing campaign. ${campaign.app.name} is an app which describes itself as ${campaign.app.description}

The creator was given these instructions for what they must include in the video in order to get paid: ${campaign.validationRequirements}

Based on these instructions, please review the video and determine if the creator has met the requirements.

EVALUATION CRITERIA:
1. Content Requirements: Does the video meet all the specified requirements in the campaign instructions?
2. Quality: Is the video of sufficient quality (good lighting, audio, editing)?
3. Authenticity: Does the video feel authentic and engaging?

Additionally, analyze if the video contains any AI-generated elements (such as AI voices, faces, backgrounds, or other content). If you detect AI-generated content, include "Tag: 512" in your response. Note that the presence of AI-generated content should not affect the approval/rejection decision.

If all criteria are met, return "APPROVED".
If any fail, return "REJECTED" and provide a detailed reason explaining:
- Which content requirements were not met (if any)
- What quality issues were observed (if any)
- What the creator needs to do to fix the issues

Be thorough in your analysis.`;

    const genResponse = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: createUserContent([
        createPartFromUri(myfile.uri || "", myfile.mimeType || "video/mp4"),
        prompt,
      ]),
    });

    if (!genResponse.text) {
      throw new ConvexError("Failed to generate AI review");
    }

    const approved = genResponse.text.includes("APPROVED");
    const hasAIContent = genResponse.text.includes("512");

    // Clean up uploaded file
    try {
      await ai.files.delete({ name: uploadedFile.name });
    } catch (error) {
      console.warn("Failed to delete uploaded file from Gemini:", error);
    }

    // Call the internal mutation to process the AI review result
    await ctx.runMutation(internal.videoReview.aiReviewVideoVersion, {
      versionId: args.versionId,
      approved,
      feedback: genResponse.text,
    });

    // Track in analytics if needed
    console.log(`AI Review completed for version ${args.versionId}:`, {
      approved,
      hasAIContent,
    });

    return { approved, feedback: genResponse.text };
  },
});
