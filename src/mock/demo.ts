import { Id } from "~/convex/_generated/dataModel";

// Demo IDs - using mock string IDs that won't conflict with real data
export const DEMO_IDS = {
  appId: "demo_app_123" as Id<"apps">,
  campaignId: "demo_campaign_123" as Id<"campaigns">,
  contractId: "demo_contract_123" as Id<"creatorContracts">,
  creatorId: "demo_creator_123" as Id<"creators">,
  userId: "demo_user_123" as Id<"users">,
};

// Demo App
export const DEMO_APP = {
  _id: DEMO_IDS.appId,
  name: "TechFlow Pro",
  description:
    "A revolutionary productivity app that helps users streamline their workflow with AI-powered suggestions and project management tools.",
  logo: "https://images.unsplash.com/photo-1611224923853-80b023f02d71?w=200&h=200&fit=crop&crop=center",
  _creationTime: Date.now() - 30 * 24 * 60 * 60 * 1000, // 30 days ago
};

// Demo Creators Data
const DEMO_CREATORS = [
  {
    id: "demo_creator_001",
    name: "Alex Thompson",
    avatarUrl:
      "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&h=150&fit=crop&crop=face",
    followers: 125000,
    contractId: "demo_contract_001",
  },
  {
    id: "demo_creator_002",
    name: "Sarah Williams",
    avatarUrl:
      "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150&h=150&fit=crop&crop=face",
    followers: 89000,
    contractId: "demo_contract_002",
  },
  {
    id: "demo_creator_003",
    name: "Michael Anderson",
    avatarUrl:
      "https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=150&h=150&fit=crop&crop=face",
    followers: 156000,
    contractId: "demo_contract_003",
  },
  {
    id: "demo_creator_004",
    name: "Emma Wilson",
    avatarUrl:
      "https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=150&h=150&fit=crop&crop=face",
    followers: 203000,
    contractId: "demo_contract_004",
  },
  {
    id: "demo_creator_005",
    name: "James Mitchell",
    avatarUrl:
      "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150&h=150&fit=crop&crop=face",
    followers: 67000,
    contractId: "demo_contract_005",
  },
  {
    id: "demo_creator_006",
    name: "Lisa Brown",
    avatarUrl:
      "https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=150&h=150&fit=crop&crop=face",
    followers: 98000,
    contractId: "demo_contract_006",
  },
  {
    id: "demo_creator_007",
    name: "Jake Davis",
    avatarUrl:
      "https://images.unsplash.com/photo-1507591064344-4c6ce005b128?w=150&h=150&fit=crop&crop=face",
    followers: 142000,
    contractId: "demo_contract_007",
  },
  {
    id: "demo_creator_008",
    name: "Sophie Taylor",
    avatarUrl:
      "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&h=150&fit=crop&crop=face",
    followers: 178000,
    contractId: "demo_contract_008",
  },
];

// Function to generate demo campaign with custom app name
export const generateDemoCampaign = (appName: string = "TechFlow Pro") => ({
  _id: DEMO_IDS.campaignId,
  appId: DEMO_IDS.appId,
  name: `${appName} Launch Campaign`,
  type: "challenge" as const,
  status: "active" as const,
  isPublic: true,
  prizePool: 50000,
  creatorBrief: `We're launching ${appName}, a revolutionary productivity app that helps users streamline their workflow. We want creators to showcase how our app transforms daily tasks and improves efficiency.

Key features to highlight:
- AI-powered suggestions that understand context
- Integrated project management tools
- Real-time collaboration features
- Smart automation assistance

Show your audience how ${appName} saves time and reduces friction in real-world scenarios.`,
  validationRequirements: `Your video must include:
1. A genuine demonstration of using ${appName} for at least 2 minutes
2. Clear explanation of at least 3 key features
3. Before/after comparison of your workflow
4. Call-to-action directing viewers to download the app
5. Use of provided hashtags: #${appName.replace(/\s+/g, "")} #ProductivityHack #WorkflowTools`,
  manualVideoReviewRequired: true,
  endDate: Date.now() + 60 * 24 * 60 * 60 * 1000, // 60 days from now
  _creationTime: Date.now() - 25 * 24 * 60 * 60 * 1000, // 25 days ago
  // Add creatorContracts property for the campaigns list
  creatorContracts: DEMO_CREATORS.map((creator) => ({
    _id: creator.contractId as Id<"creatorContracts">,
    status: "active" as const,
    creatorId: creator.id as Id<"creators">,
    campaignId: DEMO_IDS.campaignId,
    appId: DEMO_IDS.appId,
  })),
});

// Default campaign for backward compatibility
export const DEMO_CAMPAIGN = generateDemoCampaign();

// Demo Navigation Item
export const DEMO_NAV_ITEM = {
  name: "TechFlow Pro Launch (Demo)",
  logo: DEMO_APP.logo,
  appId: DEMO_IDS.appId,
};

// Demo Videos Data
const generateDemoVideo = (
  id: string,
  title: string,
  platform: string,
  views: number,
  likes: number,
  comments: number,
  shares: number,
  creatorId: string,
  status:
    | "approved"
    | "rejected"
    | "ai_reviewing"
    | "needs_manual_review" = "approved",
  earnings: number = 0,
  daysAgo: number = 1,
) => {
  // Use actual working video URLs for demo
  let url: string;
  if (platform === "youtube") {
    url = "https://www.youtube.com/shorts/oXwujuphEMc";
  } else if (platform === "tiktok") {
    url = "https://www.tiktok.com/@aliabdaal/video/7511358278228626710?lang=en";
  } else {
    // Instagram
    url = "https://www.instagram.com/reel/DL-Ffe9PFpV/";
  }

  return {
    _id: `demo_video_${id}` as Id<"contractVideos">,
    contractId:
      `demo_contract_${creatorId.split("_")[2]}` as Id<"creatorContracts">,
    appId: DEMO_IDS.appId,
    creatorId: creatorId as Id<"creators">,
    url,
    title,
    platform,
    views,
    likes,
    comments,
    shares,
    bookmarks: Math.floor(likes * 0.1),
    status,
    earnings,
    postDate: Date.now() - daysAgo * 24 * 60 * 60 * 1000,
    lastUpdated: Date.now() - daysAgo * 24 * 60 * 60 * 1000,
    _creationTime: Date.now() - daysAgo * 24 * 60 * 60 * 1000,
    // Additional properties to match Video type
    rejectionReason:
      status === "rejected"
        ? "Content doesn't showcase key features clearly"
        : undefined,
    submittedAt: Date.now() - daysAgo * 24 * 60 * 60 * 1000,
    approvedAt:
      status === "approved"
        ? Date.now() - (daysAgo - 1) * 24 * 60 * 60 * 1000
        : undefined,
    aiReviewScore:
      status === "approved" ? 0.85 + Math.random() * 0.15 : Math.random() * 0.7,
    manualReviewRequired: status === "needs_manual_review",
    thumbnailUrl: undefined,
    duration: Math.floor(Math.random() * 120) + 30, // 30-150 seconds
    description: `Demo video content for ${title}`,
    hashtags: ["#TechFlowPro", "#productivity", "#coding"],
    mentions: [],
    musicTrack: undefined,
    location: undefined,
    isSponsored: true,
    sponsorshipDisclosure: "Sponsored by TechFlow Pro",
  };
};

// Generic video titles that can work with any app
const GENERIC_VIDEO_TITLES = [
  // Alex Thompson's videos (demo_creator_001) - 4 videos
  {
    title: "🚀 This App Changed Everything! Full Review",
    platform: "youtube",
  },
  { title: "Productivity Hack You NEED to Try!", platform: "tiktok" },
  {
    title: "Before vs After: My Transformation",
    platform: "instagram",
  },
  {
    title: "Quick Setup Guide: Getting Started in 5 Minutes",
    platform: "youtube",
  },

  // Sarah Williams's videos (demo_creator_002) - 3 videos
  { title: "The Ultimate Companion App", platform: "youtube" },
  { title: "Why Everyone Should Use This App", platform: "tiktok" },
  { title: "My Honest Review After 30 Days", platform: "youtube" },

  // Michael Anderson's videos (demo_creator_003) - 8 videos
  { title: "This App Made Me 10x More Productive", platform: "tiktok" },
  {
    title: "New App vs Traditional Tools: Ultimate Comparison",
    platform: "youtube",
  },
  {
    title: "Day in the Life: Using This Game-Changer",
    platform: "instagram",
  },
  { title: "How This App Saved Me 20 Hours This Week", platform: "tiktok" },
  {
    title: "Advanced Features Deep Dive: What You're Missing",
    platform: "youtube",
  },
  { title: "Team Collaboration Made Simple", platform: "tiktok" },
  { title: "AI-Powered Features: A Game Changer", platform: "youtube" },
  { title: "From Beginner to Pro: My Journey", platform: "instagram" },

  // Emma Wilson's videos (demo_creator_004) - 6 videos
  {
    title: "Senior Professional Reacts to New App",
    platform: "youtube",
  },
  { title: "App Features That Will Blow Your Mind", platform: "tiktok" },
  { title: "From Burnout to Breakthrough: My Journey", platform: "instagram" },
  { title: "Building Something Amazing with New Tools", platform: "youtube" },
  { title: "Review Process Revolutionized", platform: "tiktok" },
  { title: "Performance Optimization Secrets", platform: "youtube" },

  // James Mitchell's videos (demo_creator_005) - 4 videos
  { title: "Game Changer for Beginners", platform: "youtube" },
  { title: "Quick Tips for Better Results", platform: "tiktok" },
  { title: "My First Month Experience", platform: "instagram" },
  { title: "Learning Curve: What I Wish I Knew", platform: "youtube" },

  // Lisa Brown's videos (demo_creator_006) - 7 videos
  {
    title: "New Tool vs Popular Alternative: Honest Comparison",
    platform: "youtube",
  },
  { title: "Why I Switched to This App", platform: "tiktok" },
  { title: "Workflow Setup Guide", platform: "instagram" },
  { title: "Advanced Features Deep Dive", platform: "youtube" },
  { title: "Productivity Hacks That Actually Work", platform: "tiktok" },
  { title: "Quality Improvement Tips", platform: "youtube" },
  { title: "Remote Work Efficiency Boost", platform: "instagram" },

  // Jake Davis's videos (demo_creator_007) - 3 videos
  { title: "The Future is Here", platform: "youtube" },
  { title: "Speed Run with New Tools", platform: "tiktok" },
  { title: "Tips from a Pro", platform: "instagram" },

  // Sophie Taylor's videos (demo_creator_008) - 5 videos
  { title: "How This App Transformed My Business", platform: "youtube" },
  { title: "Must-Have Tool for Remote Workers", platform: "tiktok" },
  { title: "Building Better Results with New Tools", platform: "instagram" },
  { title: "1 Month Results & ROI Analysis", platform: "youtube" },
  { title: "Scaling Team Efficiency", platform: "tiktok" },

  // Pending/review videos
  { title: "Security Features Review", platform: "youtube" },
  { title: "Is This App Worth the Hype?", platform: "tiktok" },
  { title: "Enterprise Features Overview", platform: "youtube" },
  { title: "Integration Tutorial", platform: "instagram" },

  // Rejected videos
  { title: "Why This App Might Not Be For Everyone", platform: "youtube" },
  { title: "Pricing Concerns Discussion", platform: "tiktok" },
];

// Video stats data (views, likes, comments, shares, creator, status, earnings, daysAgo)
const VIDEO_STATS = [
  // Alex Thompson - 4 videos (moderate creator)
  [45000, 3200, 180, 450, "demo_creator_001", "approved", 225, 2],
  [38000, 2800, 150, 380, "demo_creator_001", "approved", 190, 3],
  [52000, 4100, 220, 520, "demo_creator_001", "approved", 260, 4],
  [34000, 2500, 120, 340, "demo_creator_001", "approved", 170, 5],

  // Sarah Williams - 3 videos (consistent creator)
  [62000, 4800, 280, 620, "demo_creator_002", "approved", 310, 1],
  [58000, 4400, 250, 580, "demo_creator_002", "approved", 290, 2],
  [54000, 4100, 230, 540, "demo_creator_002", "approved", 270, 3],

  // Michael Anderson - 8 videos (very active creator)
  [78000, 6100, 350, 780, "demo_creator_003", "approved", 390, 8],
  [72000, 5600, 320, 720, "demo_creator_003", "approved", 360, 1],
  [65000, 5000, 280, 650, "demo_creator_003", "approved", 325, 2],
  [89000, 7000, 400, 890, "demo_creator_003", "approved", 445, 3],
  [82000, 6400, 360, 820, "demo_creator_003", "approved", 410, 4],
  [76000, 5900, 330, 760, "demo_creator_003", "approved", 380, 5],
  [68000, 5300, 290, 680, "demo_creator_003", "approved", 340, 6],
  [74000, 5800, 310, 740, "demo_creator_003", "approved", 370, 7],

  // Emma Wilson - 6 videos (active creator)
  [71000, 5500, 310, 710, "demo_creator_004", "approved", 355, 4],
  [63000, 4800, 260, 630, "demo_creator_004", "approved", 315, 5],
  [85000, 6700, 380, 850, "demo_creator_004", "approved", 425, 2],
  [59000, 4500, 240, 590, "demo_creator_004", "approved", 295, 3],
  [77000, 6000, 340, 770, "demo_creator_004", "approved", 385, 6],
  [69000, 5400, 300, 690, "demo_creator_004", "approved", 345, 7],

  // James Mitchell - 4 videos (moderate creator)
  [43000, 3200, 170, 430, "demo_creator_005", "approved", 215, 6],
  [56000, 4300, 240, 560, "demo_creator_005", "approved", 280, 7],
  [48000, 3700, 200, 480, "demo_creator_005", "approved", 240, 8],
  [52000, 4000, 220, 520, "demo_creator_005", "approved", 260, 9],

  // Lisa Brown - 7 videos (very active creator)
  [66000, 5100, 290, 660, "demo_creator_006", "approved", 330, 3],
  [73000, 5700, 330, 730, "demo_creator_006", "approved", 365, 4],
  [58000, 4400, 250, 580, "demo_creator_006", "approved", 290, 5],
  [80000, 6200, 350, 800, "demo_creator_006", "approved", 400, 1],
  [64000, 4900, 270, 640, "demo_creator_006", "approved", 320, 6],
  [72000, 5600, 320, 720, "demo_creator_006", "approved", 360, 7],
  [68000, 5200, 290, 680, "demo_creator_006", "approved", 340, 8],

  // Jake Davis - 3 videos (new creator)
  [95000, 7500, 420, 950, "demo_creator_007", "approved", 475, 2],
  [88000, 6900, 390, 880, "demo_creator_007", "approved", 440, 3],
  [92000, 7200, 410, 920, "demo_creator_007", "approved", 460, 4],

  // Sophie Taylor - 5 videos (active creator)
  [70000, 5400, 300, 700, "demo_creator_008", "approved", 350, 3],
  [75000, 5800, 330, 750, "demo_creator_008", "approved", 375, 4],
  [54000, 4100, 230, 540, "demo_creator_008", "approved", 270, 5],
  [68000, 5200, 290, 680, "demo_creator_008", "approved", 340, 6],
  [82000, 6400, 360, 820, "demo_creator_008", "approved", 410, 7],

  // Additional approved videos
  [45000, 3400, 180, 450, "demo_creator_002", "approved", 225, 1],
  [52000, 4000, 220, 520, "demo_creator_005", "approved", 260, 2],
  [38000, 2900, 150, 380, "demo_creator_007", "approved", 190, 1],
  [41000, 3100, 170, 410, "demo_creator_006", "approved", 205, 3],

  // More approved videos
  [28000, 2100, 120, 280, "demo_creator_003", "approved", 140, 4],
  [32000, 2400, 140, 320, "demo_creator_008", "approved", 160, 5],
];

// Function to generate demo videos with custom app name
export const generateDemoVideos = (_appName: string = "TechFlow Pro") => {
  return GENERIC_VIDEO_TITLES.map((videoData, index) => {
    const stats = VIDEO_STATS[index];
    if (!stats) return null;

    const [
      views,
      likes,
      comments,
      shares,
      creatorId,
      status,
      earnings,
      daysAgo,
    ] = stats;

    return generateDemoVideo(
      String(index + 1).padStart(3, "0"),
      videoData.title,
      videoData.platform,
      views as number,
      likes as number,
      comments as number,
      shares as number,
      creatorId as string,
      status as
        | "approved"
        | "rejected"
        | "ai_reviewing"
        | "needs_manual_review",
      earnings as number,
      daysAgo as number,
    );
  }).filter((v): v is NonNullable<typeof v> => v !== null);
};

// Default videos for backward compatibility
export const DEMO_VIDEOS = generateDemoVideos();

// Note: Creator-specific demo data removed - demo mode is only for app founders

// Demo App Founder Dashboard Data
export const getDemoAppFounderDashboard = (
  appName: string = "TechFlow Pro",
) => {
  const allVideos = generateDemoVideos(appName);
  const approvedVideos = allVideos.filter((v) => v.status === "approved");
  const totalCampaignEarnings = approvedVideos.reduce(
    (sum, v) => sum + v.earnings,
    0,
  );

  // Count videos by status
  const approvedCount = allVideos.filter((v) => v.status === "approved").length;
  const pendingCount = allVideos.filter(
    (v) => v.status === "ai_reviewing" || v.status === "needs_manual_review",
  ).length;
  const rejectedCount = allVideos.filter((v) => v.status === "rejected").length;

  return {
    publishedVideos: allVideos,
    videoStatusCountsByContractStatus: {
      active: {
        draft: 0,
        review: pendingCount,
        approved: approvedCount,
        needs_revision: rejectedCount,
      },
    } as Record<
      string,
      {
        draft: number;
        review: number;
        approved: number;
        needs_revision: number;
      }
    >,
    unpaidCreatorContractsToPay: totalCampaignEarnings,
    allCreators: DEMO_CREATORS.map((creator) => ({
      _id: creator.id as Id<"creators">,
      name: creator.name,
      contract: {
        _id: creator.contractId as Id<"creatorContracts">,
        status: "active" as const,
        creatorId: creator.id as Id<"creators">,
        campaignId: DEMO_IDS.campaignId,
        appId: DEMO_IDS.appId,
      },
    })),
    campaign: DEMO_CAMPAIGN,
    appCreatorContracts: DEMO_CREATORS.map((creator, _) => ({
      _id: creator.contractId as Id<"creatorContracts">,
      status: "active" as const,
      creatorId: creator.id as Id<"creators">,
      campaignId: DEMO_IDS.campaignId,
      appId: DEMO_IDS.appId,
      paidAmount: 0,
      startDate: Date.now() - 30 * 24 * 60 * 60 * 1000, // 30 days ago
      endDate: Date.now() + 60 * 24 * 60 * 60 * 1000, // 60 days from now
      flatFee: {
        perVideo: 0, // No flat fee per video
        timePeriod: {
          days: 30,
          amount: 0, // No monthly flat fee
        },
      },
      cpmRate: {
        type: "perVideo" as const,
        rate: 5.0, // $5 CPM for all creators
        threshold: 1000, // Minimum views for CPM
        maxPayout: undefined, // No max payout
      },
    })),
    totalCampaignEarnings,
    remainingBudget: DEMO_CAMPAIGN.prizePool - totalCampaignEarnings,
    videoProjectsDetails: getDemoVideoProjects(appName).map((project) => ({
      creatorName:
        DEMO_CREATORS.find((c) => c.id === project.creatorId)?.name ||
        "Demo Creator",
      projectTitle: project.title,
      status: project.status,
      contractStatus: "active" as const,
      projectId: project.projectId,
      creatorId: project.creatorId as Id<"creators">,
      contractId: project.contractId as Id<"creatorContracts">,
      createdAt: project.createdAt,
      linkedVideoTitle: null,
    })),
  };
};

// Demo Analytics Data for Campaign Analytics
export const getDemoCampaignAnalytics = (appName: string = "TechFlow Pro") => {
  const allVideos = generateDemoVideos(appName);
  const approvedVideos = allVideos.filter((v) => v.status === "approved");
  const pendingVideos = allVideos.filter(
    (v) => v.status === "ai_reviewing" || v.status === "needs_manual_review",
  );
  const rejectedVideos = allVideos.filter((v) => v.status === "rejected");

  // Calculate totals by platform
  const youtubeVideos = allVideos.filter((v) => v.platform === "youtube");
  const tiktokVideos = allVideos.filter((v) => v.platform === "tiktok");
  const instagramVideos = allVideos.filter((v) => v.platform === "instagram");

  const youtubeTotalViews = youtubeVideos.reduce((sum, v) => sum + v.views, 0);
  const tiktokTotalViews = tiktokVideos.reduce((sum, v) => sum + v.views, 0);
  const instagramTotalViews = instagramVideos.reduce(
    (sum, v) => sum + v.views,
    0,
  );

  const totalViews = youtubeTotalViews + tiktokTotalViews + instagramTotalViews;

  // Calculate actual median views from all videos
  const allViewCounts = allVideos.map((v) => v.views).sort((a, b) => a - b);
  const medianViews =
    allViewCounts.length % 2 === 0
      ? (allViewCounts[Math.floor(allViewCounts.length / 2) - 1] +
          allViewCounts[Math.floor(allViewCounts.length / 2)]) /
        2
      : allViewCounts[Math.floor(allViewCounts.length / 2)];

  return {
    platforms: [
      {
        platform: "youtube",
        totalVideos: youtubeVideos.length,
        currentViews: youtubeTotalViews,
        currentLikes: youtubeVideos.reduce((sum, v) => sum + v.likes, 0),
        currentComments: youtubeVideos.reduce((sum, v) => sum + v.comments, 0),
        currentShares: youtubeVideos.reduce((sum, v) => sum + v.shares, 0),
        viewsGrowth24h: 12.8,
        likesGrowth24h: 15.3,
        commentsGrowth24h: 18.7,
        sharesGrowth24h: 14.2,
        historicalData: [
          {
            date: "2024-01-20",
            views: Math.floor(youtubeTotalViews * 0.7),
            likes: 0,
            comments: 0,
            shares: 0,
            videosWithData: Math.floor(youtubeVideos.length * 0.7),
          },
          {
            date: "2024-01-21",
            views: Math.floor(youtubeTotalViews * 0.8),
            likes: 0,
            comments: 0,
            shares: 0,
            videosWithData: Math.floor(youtubeVideos.length * 0.8),
          },
          {
            date: "2024-01-22",
            views: Math.floor(youtubeTotalViews * 0.9),
            likes: 0,
            comments: 0,
            shares: 0,
            videosWithData: Math.floor(youtubeVideos.length * 0.9),
          },
          {
            date: "2024-01-23",
            views: youtubeTotalViews,
            likes: 0,
            comments: 0,
            shares: 0,
            videosWithData: youtubeVideos.length,
          },
        ],
        videos: youtubeVideos.map((v, index) => {
          const creator = DEMO_CREATORS.find((c) => c.id === v.creatorId);
          return {
            ...v,
            creatorName: creator?.name || "Unknown Creator",
            hasAnalyticsData: true,
            videoId: v._id,
            rank: index + 1,
            medianMultiplier: (v.views / medianViews).toFixed(1),
            creator: {
              name: creator?.name || "Unknown Creator",
              followers: creator?.followers || 0,
            },
          };
        }),
      },
      {
        platform: "tiktok",
        totalVideos: tiktokVideos.length,
        currentViews: tiktokTotalViews,
        currentLikes: tiktokVideos.reduce((sum, v) => sum + v.likes, 0),
        currentComments: tiktokVideos.reduce((sum, v) => sum + v.comments, 0),
        currentShares: tiktokVideos.reduce((sum, v) => sum + v.shares, 0),
        viewsGrowth24h: 28.4,
        likesGrowth24h: 32.1,
        commentsGrowth24h: 29.8,
        sharesGrowth24h: 35.6,
        historicalData: [
          {
            date: "2024-01-20",
            views: Math.floor(tiktokTotalViews * 0.6),
            likes: 0,
            comments: 0,
            shares: 0,
            videosWithData: Math.floor(tiktokVideos.length * 0.6),
          },
          {
            date: "2024-01-21",
            views: Math.floor(tiktokTotalViews * 0.75),
            likes: 0,
            comments: 0,
            shares: 0,
            videosWithData: Math.floor(tiktokVideos.length * 0.75),
          },
          {
            date: "2024-01-22",
            views: Math.floor(tiktokTotalViews * 0.85),
            likes: 0,
            comments: 0,
            shares: 0,
            videosWithData: Math.floor(tiktokVideos.length * 0.85),
          },
          {
            date: "2024-01-23",
            views: tiktokTotalViews,
            likes: 0,
            comments: 0,
            shares: 0,
            videosWithData: tiktokVideos.length,
          },
        ],
        videos: tiktokVideos.map((v, index) => {
          const creator = DEMO_CREATORS.find((c) => c.id === v.creatorId);
          return {
            ...v,
            creatorName: creator?.name || "Unknown Creator",
            hasAnalyticsData: true,
            videoId: v._id,
            rank: index + 1,
            medianMultiplier: (v.views / medianViews).toFixed(1),
            creator: {
              name: creator?.name || "Unknown Creator",
              followers: creator?.followers || 0,
            },
          };
        }),
      },
      {
        platform: "instagram",
        totalVideos: instagramVideos.length,
        currentViews: instagramTotalViews,
        currentLikes: instagramVideos.reduce((sum, v) => sum + v.likes, 0),
        currentComments: instagramVideos.reduce(
          (sum, v) => sum + v.comments,
          0,
        ),
        currentShares: instagramVideos.reduce((sum, v) => sum + v.shares, 0),
        viewsGrowth24h: 8.9,
        likesGrowth24h: 11.2,
        commentsGrowth24h: 7.4,
        sharesGrowth24h: 9.8,
        historicalData: [
          {
            date: "2024-01-20",
            views: Math.floor(instagramTotalViews * 0.75),
            likes: 0,
            comments: 0,
            shares: 0,
            videosWithData: Math.floor(instagramVideos.length * 0.75),
          },
          {
            date: "2024-01-21",
            views: Math.floor(instagramTotalViews * 0.85),
            likes: 0,
            comments: 0,
            shares: 0,
            videosWithData: Math.floor(instagramVideos.length * 0.85),
          },
          {
            date: "2024-01-22",
            views: Math.floor(instagramTotalViews * 0.92),
            likes: 0,
            comments: 0,
            shares: 0,
            videosWithData: Math.floor(instagramVideos.length * 0.92),
          },
          {
            date: "2024-01-23",
            views: instagramTotalViews,
            likes: 0,
            comments: 0,
            shares: 0,
            videosWithData: instagramVideos.length,
          },
        ],
        videos: instagramVideos.map((v, index) => {
          const creator = DEMO_CREATORS.find((c) => c.id === v.creatorId);
          return {
            ...v,
            creatorName: creator?.name || "Unknown Creator",
            hasAnalyticsData: true,
            videoId: v._id,
            rank: index + 1,
            medianMultiplier: (v.views / medianViews).toFixed(1),
            creator: {
              name: creator?.name || "Unknown Creator",
              followers: creator?.followers || 0,
            },
          };
        }),
      },
    ],
    campaignSummary: {
      totalContracts: DEMO_CREATORS.length,
      creatorsWithVideos: DEMO_CREATORS.length,
      totalVideos: DEMO_VIDEOS.length,
    },
    videoBreakdown: {
      all: {
        count: DEMO_VIDEOS.length,
        percentage: 100,
        totalViews: totalViews,
        medianViews: medianViews,
      },
      approved: {
        count: approvedVideos.length,
        percentage: Math.round(
          (approvedVideos.length / DEMO_VIDEOS.length) * 100,
        ),
        totalViews: approvedVideos.reduce((sum, v) => sum + v.views, 0),
        medianViews: Math.floor(
          approvedVideos.reduce((sum, v) => sum + v.views, 0) /
            approvedVideos.length,
        ),
      },
      rejected: {
        count: rejectedVideos.length,
        percentage: Math.round(
          (rejectedVideos.length / DEMO_VIDEOS.length) * 100,
        ),
        totalViews: rejectedVideos.reduce((sum, v) => sum + v.views, 0),
        medianViews:
          rejectedVideos.length > 0
            ? Math.floor(
                rejectedVideos.reduce((sum, v) => sum + v.views, 0) /
                  rejectedVideos.length,
              )
            : 0,
      },
      pending: {
        count: pendingVideos.length,
        percentage: Math.round(
          (pendingVideos.length / DEMO_VIDEOS.length) * 100,
        ),
        totalViews: pendingVideos.reduce((sum, v) => sum + v.views, 0),
        medianViews:
          pendingVideos.length > 0
            ? Math.floor(
                pendingVideos.reduce((sum, v) => sum + v.views, 0) /
                  pendingVideos.length,
              )
            : 0,
      },
    },
    creatorSignups: [
      { date: "2024-01-15", signups: 2, cumulativeSignups: 2 },
      { date: "2024-01-16", signups: 1, cumulativeSignups: 3 },
      { date: "2024-01-17", signups: 3, cumulativeSignups: 6 },
      { date: "2024-01-18", signups: 1, cumulativeSignups: 7 },
      { date: "2024-01-19", signups: 1, cumulativeSignups: 8 },
    ],
  };
};

// Demo Leaderboard Data for Analytics (shows creator performance)
export const getDemoLeaderboard = (appName: string = "TechFlow Pro") => {
  const allVideos = generateDemoVideos(appName);
  // Calculate stats for each creator
  const creatorStats = DEMO_CREATORS.map((creator) => {
    const creatorVideos = allVideos.filter(
      (v) => v.creatorId === creator.id && v.status === "approved",
    );
    const totalViews = creatorVideos.reduce((sum, v) => sum + v.views, 0);
    const totalLikes = creatorVideos.reduce((sum, v) => sum + v.likes, 0);
    const totalVideos = creatorVideos.length;

    return {
      creatorId: creator.id,
      name: creator.name,
      avatarUrl: creator.avatarUrl,
      totalViews,
      totalLikes,
      totalVideos,
      avgViews: totalVideos > 0 ? Math.floor(totalViews / totalVideos) : 0,
    };
  })
    .filter((creator) => creator.totalVideos > 0) // Only include creators with videos
    .sort((a, b) => b.totalViews - a.totalViews); // Sort by total views

  return creatorStats;
};

// Demo Partnership/Contract Data
export const getDemoPartnership = () => {
  return {
    _id: DEMO_IDS.contractId,
    status: "active" as const,
    app: DEMO_APP,
    campaign: DEMO_CAMPAIGN,
    creatorId: DEMO_IDS.creatorId,
    appId: DEMO_IDS.appId,
    campaignId: DEMO_IDS.campaignId,
    signedAt: Date.now() - 20 * 24 * 60 * 60 * 1000, // 20 days ago
    terms: {
      flatFee: 2500,
      bonusPerVideo: 100,
      viewsThreshold: 10000,
      totalVideosRequired: 10,
    },
    _creationTime: Date.now() - 20 * 24 * 60 * 60 * 1000,
  };
};

// Demo Competitors Data
export const getDemoCompetitors = () => {
  return [
    {
      _id: "demo_competitor_1",
      name: "ProductivityPro",
      description: "AI-powered assistant with smart suggestions",
      logo: "https://images.unsplash.com/photo-1555066931-4365d14bab8c?w=200&h=200&fit=crop&crop=center",
      website: "https://productivitypro.app",
      category: "Productivity Tools",
      pricing: "Free tier + $19/month",
      keyFeatures: ["Smart suggestions", "Task review", "Error detection"],
      marketPosition: "Direct competitor",
    },
    {
      _id: "demo_competitor_2",
      name: "WorkflowStudio",
      description: "Integrated workspace with workflow automation",
      logo: "https://images.unsplash.com/photo-1518186285589-2f7649de83e0?w=200&h=200&fit=crop&crop=center",
      website: "https://workflowstudio.app",
      category: "Workflow & Automation",
      pricing: "$29/month",
      keyFeatures: [
        "Workflow automation",
        "Team collaboration",
        "Project templates",
      ],
      marketPosition: "Indirect competitor",
    },
  ];
};

// Demo Video Projects Data for VideoFeedback
export const getDemoVideoProjects = (appName: string = "TechFlow Pro") => {
  return [
    {
      projectId: "demo_project_001" as Id<"creatorVideoProjects">,
      title: `${appName} Product Demo Video`,
      contractId: DEMO_IDS.contractId,
      contractVideoId: undefined,
      status: "review" as const,
      createdAt: Date.now() - 5 * 24 * 60 * 60 * 1000, // 5 days ago
      creatorId: "demo_creator_002",
      versions: [
        {
          id: "demo_version_001" as Id<"creatorVideoVersion">,
          status: "review" as const,
          videoUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
          duration: 180, // 3 minutes
        },
        {
          id: "demo_version_002" as Id<"creatorVideoVersion">,
          status: "approved" as const,
          videoUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
          duration: 195, // 3 minutes 15 seconds
        },
      ],
    },
    {
      projectId: "demo_project_002" as Id<"creatorVideoProjects">,
      title: `${appName} Tutorial Series - Episode 1`,
      contractId: DEMO_IDS.contractId,
      contractVideoId: undefined,
      status: "draft" as const,
      createdAt: Date.now() - 3 * 24 * 60 * 60 * 1000, // 3 days ago
      creatorId: "demo_creator_005",
      versions: [
        {
          id: "demo_version_003" as Id<"creatorVideoVersion">,
          status: "draft" as const,
          videoUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
          duration: 420, // 7 minutes
        },
      ],
    },
  ];
};

// Demo Competitor Videos Data
export const getDemoCompetitorVideos = (_appName: string = "TechFlow Pro") => {
  return [
    {
      id: "comp_video_1",
      url: "https://www.tiktok.com/@productivitytips/video/7234567890123456789",
      description:
        "Why ProductivityPro is better than other AI tools! #productivity #ai #workflow",
      platform: "tiktok" as const,
      views: 45000,
      likes: 3200,
      comments: 180,
      shares: 450,
      userHandle: "productivitytips",
      hashtags: ["#productivity", "#ai", "#workflow", "#tools"],
      campaignIds: ["TechFlow Pro Launch Campaign"],
    },
    {
      id: "comp_video_2",
      url: "https://www.tiktok.com/@techreview/video/7234567890123456790",
      description:
        "WorkflowStudio demo - this is game changing! #workflow #automation #productivity",
      platform: "tiktok" as const,
      views: 32000,
      likes: 2800,
      comments: 95,
      shares: 320,
      userHandle: "techreview",
      hashtags: ["#workflow", "#automation", "#productivity", "#efficiency"],
      campaignIds: ["TechFlow Pro Launch Campaign"],
    },
  ];
};

// Demo Payouts Data
export const getDemoPayouts = (appName: string = "TechFlow Pro") => {
  const allVideos = generateDemoVideos(appName);
  const approvedVideos = allVideos.filter((v) => v.status === "approved");
  const totalEarnings = approvedVideos.reduce((sum, v) => sum + v.earnings, 0);

  const creatorPayouts = DEMO_CREATORS.map((creator) => {
    const creatorApprovedVideos = approvedVideos.filter(
      (v) => v.creatorId === creator.id,
    );
    const pendingAmount = creatorApprovedVideos.reduce(
      (sum, v) => sum + v.earnings,
      0,
    );

    return {
      _id: creator.id as Id<"creators">,
      name: creator.name,
      avatarUrl: creator.avatarUrl,
      pendingAmount,
      paidAmount: 0,
      contract: {
        _id: creator.contractId as Id<"creatorContracts">,
        status: "active" as const,
      },
      videos: creatorApprovedVideos,
    };
  }).filter((creator) => creator.pendingAmount > 0); // Only include creators with earnings

  return {
    totalPending: totalEarnings,
    totalPaid: 0,
    creators: creatorPayouts,
  };
};

// Note: Chat messages removed - demo mode is only for app founders, not creators
export const getDemoChatMessages = () => {
  return []; // Empty array - no creator chat in founder demo mode
};
