# Social Media Integration

## Overview

The system integrates with TikTok, Instagram, and YouTube to authenticate creators, track videos, fetch analytics, and automatically discover new posts. Each platform has unique OAuth flows, token refresh mechanisms, and API quirks.

## OAuth Token Storage

Tokens are stored in the `creatorAuthTokens` table, with arrays for each platform to support multiple accounts:

```typescript
// From convex/schema.ts
creatorAuthTokens: defineTable({
  creatorId: v.id("creators"),
  instagram: v.optional(
    v.array(
      v.object({
        handle: v.string(),
        followerCount: v.optional(v.number()),
        postCount: v.optional(v.number()),
        isPublic: v.boolean(),
        accessToken: v.string(),
        trackAutomatically: v.optional(v.array(v.id("creatorContracts"))),
      }),
    ),
  ),
  tiktok: v.optional(
    v.array(
      v.object({
        handle: v.string(),
        followerCount: v.optional(v.number()),
        postCount: v.optional(v.number()),
        isPublic: v.boolean(),
        accessToken: v.string(),
        refreshToken: v.string(),
        trackAutomatically: v.optional(v.array(v.id("creatorContracts"))),
      }),
    ),
  ),
  youtube: v.optional(
    v.array(
      v.object({
        handle: v.string(),
        followerCount: v.optional(v.number()),
        postCount: v.optional(v.number()),
        isPublic: v.boolean(),
        accessToken: v.string(),
        refreshToken: v.string(),
        trackAutomatically: v.optional(v.array(v.id("creatorContracts"))),
      }),
    ),
  ),
});
```

**Key Fields**:

- `handle` - Platform username/handle
- `accessToken` - OAuth access token
- `refreshToken` - Token for refreshing (TikTok, YouTube only)
- `trackAutomatically` - Array of contract IDs to auto-track videos for

## OAuth Provider Setup

OAuth providers are configured in `convex/auth.ts`:

### TikTok OAuth

```typescript
// From convex/auth.ts
TikTok({
  clientId: process.env.AUTH_TIKTOK_ID,
  clientSecret: process.env.AUTH_TIKTOK_SECRET,
  authorization: {
    url: "https://www.tiktok.com/v2/auth/authorize",
    params: {
      client_key: process.env.AUTH_TIKTOK_ID,
      scope: "user.info.profile,user.info.stats,video.list",
    },
  },
  profile(profile: any, tokens) {
    return {
      id: profile.data.user.open_id,
      name: profile.data.user.display_name,
      email: profile.data.user.username, // Handle used as email
      image: profile.data.user.avatar_url,
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token,
    };
  },
});
```

**Scopes**: `user.info.profile`, `user.info.stats`, `video.list`

### Instagram OAuth

```typescript
// From convex/auth.ts
{
  id: "instagram",
  authorization: {
    url: "https://www.instagram.com/oauth/authorize",
    params: {
      scope: "instagram_business_basic instagram_business_manage_insights",
      enable_fb_login: "0",
      force_authentication: "1",
    },
  },
  token: {
    url: "https://api.instagram.com/oauth/access_token",
    async conform(response: Response) {
      // Instagram API doesn't return token_type, so we add it
      const data = await response.json();
      return new Response(JSON.stringify({
        ...data,
        token_type: "bearer",
        scope: "instagram_business_basic instagram_business_manage_insights",
      }), { headers: response.headers, status: response.status });
    },
  },
  userinfo: "https://graph.instagram.com/me?fields=id,username,account_type,name,profile_picture_url",
}
```

**Important**: Instagram tokens are **short-lived** (1 hour) and must be exchanged for long-lived tokens (60 days).

### YouTube OAuth

```typescript
// From convex/auth.ts
{
  id: "youtube",
  issuer: "https://accounts.google.com",
  authorization: {
    url: "https://accounts.google.com/o/oauth2/v2/auth",
    params: {
      scope: "https://www.googleapis.com/auth/youtube.readonly",
      access_type: "offline",
      response_type: "code",
      prompt: "consent", // Force consent to get refresh token
    },
  },
  profile(profile: any, tokens: any) {
    const channel = profile.items?.[0];
    return {
      id: channel?.id,
      name: channel?.snippet?.title,
      email: channel?.snippet?.customUrl, // Handle used as email
      image: channel?.snippet?.thumbnails?.default?.url,
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token,
    };
  },
}
```

**Scopes**: `https://www.googleapis.com/auth/youtube.readonly`

## Token Refresh Workflows

### Instagram Token Exchange

Instagram tokens start as short-lived (1 hour) and must be exchanged for long-lived (60 days):

```typescript
// From convex/socials.ts - saveInstagramAccessToken
export const saveInstagramAccessToken = internalAction({
  handler: async (ctx, args) => {
    // Exchange short-lived token for long-lived token
    const url = new URL("https://graph.instagram.com/access_token");
    url.searchParams.append("grant_type", "ig_exchange_token");
    url.searchParams.append("client_secret", process.env.AUTH_INSTAGRAM_SECRET);
    url.searchParams.append("access_token", args.shortLivedAccessToken);

    const response = await fetch(url.toString());
    const data = await response.json();

    // Long-lived token expires in 60 days
    await updateCreatorAuthTokens({
      creatorId: args.creatorId,
      platform: "instagram",
      handle: args.handle,
      accessToken: data.access_token,
    });
  },
});
```

**Refresh Process** (every ~50 days):

```typescript
// From convex/socials.ts - refreshInstagramAccessToken
const url = new URL("https://graph.instagram.com/refresh_access_token");
url.searchParams.append("grant_type", "ig_refresh_token");
url.searchParams.append("access_token", instagramAccount.accessToken);

const response = await fetch(url.toString());
const data = await response.json();
// New token expires in 60 days from refresh
```

### TikTok Token Refresh

TikTok tokens can be refreshed using the refresh token:

```typescript
// From convex/socials.ts - refreshTiktokAccessToken
const formData = new URLSearchParams();
formData.append("client_key", process.env.AUTH_TIKTOK_ID);
formData.append("client_secret", process.env.AUTH_TIKTOK_SECRET);
formData.append("grant_type", "refresh_token");
formData.append("refresh_token", tiktokAccount.refreshToken);

const response = await fetch("https://open.tiktokapis.com/v2/oauth/token/", {
  method: "POST",
  headers: { "Content-Type": "application/x-www-form-urlencoded" },
  body: formData,
});

const data = await response.json();
// Returns new access_token and refresh_token
```

### YouTube Token Refresh

YouTube tokens are refreshed using Google OAuth:

```typescript
// From convex/socials.ts - refreshYouTubeAccessToken
const url = new URL("https://oauth2.googleapis.com/token");
url.searchParams.append("client_id", process.env.AUTH_GOOGLE_ID);
url.searchParams.append("client_secret", process.env.AUTH_GOOGLE_SECRET);
url.searchParams.append("grant_type", "refresh_token");
url.searchParams.append("refresh_token", youtubeAccount.refreshToken);

const response = await fetch(url.toString(), { method: "POST" });
const data = await response.json();
// Returns new access_token (refresh_token may be same)
```

## Video Tracking

### Automatic Tracking

Videos can be automatically tracked for specific contracts:

```typescript
// From convex/socials.ts - autoTrackSocials
export const autoTrackSocials = internalAction({
  handler: async (ctx, args) => {
    for (const platform of ["instagram", "tiktok", "youtube"]) {
      for (const account of platformAuthTokens) {
        if (account.trackAutomatically) {
          for (const contractId of account.trackAutomatically) {
            const contract = await getPartnershipInternal({ contractId });

            if (contract.status !== "active") {
              // Stop tracking if contract is no longer active
              await stopTrackingVideosInternal({
                contractId,
                platform,
                handle,
              });
              continue;
            }

            // Fetch videos posted since contract start
            let videos = [];
            if (platform === "instagram") {
              videos = await getAllInstagramPosts({
                accessToken: account.accessToken,
                startDate: contract.startDate,
              });
            } else if (platform === "tiktok") {
              videos = await getAllTiktokPosts({
                accessToken: account.accessToken,
                startDate: contract.startDate,
              });
            } else if (platform === "youtube") {
              videos = await getAllYoutubePosts({
                accessToken: account.accessToken,
                startDate: contract.startDate,
              });
            }

            // Add videos to contract
            for (const video of videos) {
              await addPartnershipVideoInternal({
                contractId: contractId,
                url: video.url,
              });
            }
          }
        }
      }
    }
  },
});
```

**Cron Schedule**: Runs at 8am and 8pm daily (`convex/crons.ts`)

### Manual Video Addition

Creators can manually add videos by URL:

```typescript
// From convex/videos.ts
export const addPartnershipVideo = mutation({
  handler: async (ctx, args) => {
    // Verify video ownership
    const stats = await getVideoStats({
      url: args.url,
      creatorId: creator._id,
    });

    // Create contract video
    await ctx.db.insert("contractVideos", {
      contractId: args.contractId,
      creatorId: creator._id,
      appId: contract.appId,
      url: normalizeVideoUrl(args.url),
      platform: stats.platform,
      views: stats.views,
      // ... other stats
    });
  },
});
```

## Platform-Specific API Quirks

### Instagram

**1. Short-lived to Long-lived Token Exchange**:

- Initial token: 1 hour expiry
- Must exchange immediately for 60-day token
- Refresh every ~50 days to maintain access

**2. Pagination**:

```typescript
// From convex/socials.ts - getAllInstagramPosts
let after = null;
let hasMore = true;

while (hasMore) {
  const url = new URL("https://graph.instagram.com/me/media");
  url.searchParams.set("limit", "25"); // Max per page
  if (after) url.searchParams.set("after", after);

  const response = await fetch(url.toString());
  const data = await response.json();

  allVideos.push(...data.data);
  hasMore = !!data.paging?.next;
  after = data.paging?.cursors?.after;

  // Rate limiting delay
  if (hasMore) await new Promise((resolve) => setTimeout(resolve, 500));
}
```

**3. Media ID Lookup**:

- Instagram URLs use shortcodes (e.g., `/p/ABC123/`)
- Must paginate through all media to find matching shortcode
- Then use media ID for insights API

**4. Insights API**:

```typescript
const response = await fetch(
  `https://graph.instagram.com/v22.0/${mediaId}/insights?metric=comments,likes,saved,shares,views&period=lifetime&access_token=${accessToken}`,
);
// Returns array of metric objects with values
```

### TikTok

**1. Video ID Extraction**:

```typescript
// Handle short URLs (vm.tiktok.com)
if (url.hostname === "vm.tiktok.com") {
  const response = await fetch(args.url);
  const fullUrl = response.url; // Follow redirect
  const match = fullUrl.match(/video\/(\d+)/);
  mediaId = match[1];
} else {
  // Full URL format
  const match = args.url.match(/video\/(\d+)/);
  mediaId = match[1];
}
```

**2. Video Query API**:

```typescript
const response = await fetch(
  "https://open.tiktokapis.com/v2/video/query/?fields=id,create_time,video_description,like_count,comment_count,share_count,view_count",
  {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      filters: { video_ids: [mediaId] },
    }),
  },
);
```

**3. Pagination**:

- Uses cursor-based pagination
- `has_more` flag indicates more results
- `cursor` returned for next page

**4. Timestamp Format**:

- TikTok uses Unix timestamps in **seconds**
- Must multiply by 1000 for JavaScript Date objects

### YouTube

**1. Channel ID vs Handle Resolution**:

```typescript
// Resolve handle to channel ID
const handleResponse = await fetch(
  `https://www.googleapis.com/youtube/v3/channels?part=id&forHandle=${handle.replace(/^@/, "")}&key=${YOUTUBE_API_KEY}`,
);
const channelId = handleData.items?.[0]?.id;

// Verify video ownership
const videoChannelId = video.snippet?.channelId;
if (accountChannelId !== videoChannelId) {
  throw new Error("Video is not owned by the creator");
}
```

**2. Shorts Detection**:

```typescript
// Check if video is a YouTube Short
async function isYouTubeShort(videoId: string): Promise<boolean> {
  const shortsUrl = `https://www.youtube.com/shorts/${videoId}`;
  const response = await fetch(shortsUrl, {
    method: "HEAD",
    redirect: "manual", // Don't follow redirects
  });
  // Status 200 = valid shorts URL, 3xx = redirects (not a short)
  return response.status === 200;
}
```

**3. Uploads Playlist**:

- Channel ID format: `UCxxxxxxxxxxxxxxxxxxxxxx`
- Uploads playlist ID: `UUxxxxxxxxxxxxxxxxxxxxxx` (replace UC with UU)
- Use PlaylistItems API (100x cheaper than Search API)

**4. URL Formats**:

```typescript
// Regular: https://www.youtube.com/watch?v=VIDEO_ID
// Short: https://youtu.be/VIDEO_ID
// Shorts: https://www.youtube.com/shorts/VIDEO_ID
```

## Video Stats Fetching

### Instagram Stats

```typescript
// From convex/socials.ts - getVideoStats
const shortcode = urlParts[4]; // Extract from URL
// Find media by shortcode (requires pagination)
const mediaId = matchingMedia.id;

const response = await fetch(
  `https://graph.instagram.com/v22.0/${mediaId}/insights?metric=comments,likes,saved,shares,views&period=lifetime&access_token=${accessToken}`,
);

return {
  title: foundMedia.caption,
  postDate: new Date(foundMedia.timestamp).getTime(),
  platform: "instagram",
  comments: data.data.find((m) => m.name === "comments")?.values[0]?.value,
  likes: data.data.find((m) => m.name === "likes")?.values[0]?.value,
  bookmarks: data.data.find((m) => m.name === "saved")?.values[0]?.value,
  shares: data.data.find((m) => m.name === "shares")?.values[0]?.value,
  views: data.data.find((m) => m.name === "views")?.values[0]?.value,
};
```

### TikTok Stats

```typescript
const response = await fetch(
  "https://open.tiktokapis.com/v2/video/query/?fields=id,create_time,video_description,like_count,comment_count,share_count,view_count",
  {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}` },
    body: JSON.stringify({ filters: { video_ids: [mediaId] } }),
  },
);

return {
  title: video.video_description || "No Title",
  postDate: video.create_time * 1000, // Convert to milliseconds
  platform: "tiktok",
  comments: video.comment_count,
  likes: video.like_count,
  views: video.view_count,
  shares: video.share_count,
};
```

### YouTube Stats

```typescript
const response = await fetch(
  `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics,contentDetails&id=${mediaId}&key=${YOUTUBE_API_KEY}`,
);

const video = data.items?.[0];
const isShort = await isYouTubeShort(mediaId);

return {
  title: video.snippet?.title || "No Title",
  postDate: new Date(video.snippet?.publishedAt).getTime(),
  platform: isShort ? "youtube-shorts" : "youtube",
  comments: parseInt(video.statistics?.commentCount),
  likes: parseInt(video.statistics?.likeCount),
  views: parseInt(video.statistics?.viewCount),
};
```

## Creator Stats Updates

Follower and post counts are updated periodically:

```typescript
// From convex/socials.ts - updateCreatorStats
for (const platform of ["instagram", "tiktok", "youtube"]) {
  if (platform === "instagram") {
    const response = await fetch(
      `https://graph.instagram.com/me?fields=followers_count,media_count&access_token=${accessToken}`,
    );
    await updateCreatorInternal({
      followerCount: data.followers_count,
      postCount: data.media_count,
    });
  } else if (platform === "tiktok") {
    const response = await fetch(
      `https://open.tiktokapis.com/v2/user/info/?fields=follower_count,video_count`,
      { headers: { Authorization: `Bearer ${accessToken}` } },
    );
    await updateCreatorInternal({
      followerCount: data.data.user.follower_count,
      postCount: data.data.user.video_count,
    });
  } else if (platform === "youtube") {
    const response = await fetch(
      `https://www.googleapis.com/youtube/v3/channels?part=statistics&mine=true`,
      { headers: { Authorization: `Bearer ${accessToken}` } },
    );
    await updateCreatorInternal({
      followerCount: parseInt(stats.subscriberCount),
      postCount: parseInt(stats.videoCount),
    });
  }
}
```

**Triggered**: When creator connects account, and via cron job every 2 days

## Apify Integration

Apify is used for video downloads and profile scraping:

### Video Downloads

```typescript
// From convex/socials.ts - getDownloadUrl
const client = new ApifyClient({ token: process.env.APIFY_API_KEY });
const input = {
  url: args.url,
  ...(args.url.includes("instagram") || args.url.includes("tiktok")
    ? { mergeAV: true }
    : { mergeYoutube: { quality: 720 } }),
  proxySettings: {
    useApifyProxy: true,
    apifyProxyGroups: ["RESIDENTIAL"],
    apifyProxyCountry: "CA",
  },
};

const run = await client.actor("hVlkT1FrZB15YsUDo").call(input);
const { items } = await client.dataset(run.defaultDatasetId).listItems();
const downloadUrl = items[0].download?.[0]?.url || items[0].formats?.[0]?.url;
```

### Profile Scraping

Used for retrieving competitor videos and creator profiles:

```typescript
// TikTok profile scraping
const input = {
  profiles: [handle],
  resultsPerPage: 10,
  profileScrapeSections: ["videos"],
  profileSorting: "latest",
  shouldDownloadVideos: true,
};

const run = await client.actor("OtzYfK1ndEGdwWFKQ").call(input);
```

## Key Files

- `convex/socials.ts` - Platform APIs, token refresh, video fetching
- `convex/auth.ts` - OAuth provider configuration
- `convex/crons.ts` - Automated tracking and token refresh cron jobs
- `convex/videos.ts` - Video addition and stats updates

## Common Patterns

### Checking Token Validity

```typescript
try {
  const response = await fetch(apiEndpoint, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (response.status === 401) {
    // Token expired, refresh it
    await refreshAccessToken(platform, account);
  }
} catch (error) {
  // Handle error
}
```

### Handling Multiple Accounts

```typescript
for (const account of creatorAuthTokens.instagram || []) {
  try {
    // Try with this account
    const result = await fetchWithAccount(account);
    if (result) return result;
  } catch (error) {
    // Try next account
    continue;
  }
}
```

### Rate Limiting

```typescript
// Add delays between API calls
if (hasMore) {
  await new Promise((resolve) => setTimeout(resolve, 500));
}
```

## Edge Cases

1. **Token Expiry**: Tokens expire at different rates - Instagram (60 days), TikTok (varies), YouTube (1 hour, but refreshable)
2. **Multiple Accounts**: Creators can connect multiple accounts per platform
3. **URL Variations**: Each platform has multiple URL formats (short URLs, different domains)
4. **Ownership Verification**: YouTube requires channel ID verification to prevent tracking others' videos
5. **Shorts Detection**: YouTube Shorts require special detection logic
6. **Pagination**: Instagram and TikTok require pagination to fetch all videos
7. **Rate Limits**: All platforms have rate limits - delays are added between requests
