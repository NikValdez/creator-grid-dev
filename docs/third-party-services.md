# Third-Party Services

This document lists all third-party services and APIs integrated into the project.

## Backend & Database

### 1. Convex

- **Purpose**: Backend platform (database, real-time subscriptions, serverless functions)
- **Usage**: Primary backend infrastructure
- **Configuration**: Configured via `convex.config.ts`

## Payment Processing

### 2. Stripe

- **Purpose**: Payment processing and Connect accounts for creator payouts
- **Usage**:
  - Payment processing for creators
  - Stripe Connect for automatic payouts
  - Platform fee collection
- **Environment Variables**:
  - `STRIPE_SECRET_KEY`
  - `STRIPE_WEBHOOK_SECRET`
  - `STRIPE_AFFILIATE_SECRET_KEY`
- **Files**: `convex/stripe.ts`, `convex/stripeApp.ts`

## Email Services

### 3. Resend

- **Purpose**: Email delivery service (transactional emails, contact management, audiences)
- **Usage**:
  - Transactional email delivery
  - Contact management
  - Email audience segmentation
- **Environment Variables**: `AUTH_RESEND_KEY`
- **Files**: `convex/resend.ts`, `convex/email/`

### 4. React Email

- **Purpose**: Email template components
- **Usage**: Building email templates for transactional emails
- **Files**: `convex/email/templates/`

## Analytics & Monitoring

### 5. Mixpanel

- **Purpose**: Product analytics and event tracking
- **Usage**: User behavior tracking, event analytics
- **Environment Variables**: `MIXPANEL_TOKEN`
- **Files**: `convex/mixpanel.ts`, `src/utils/mixpanel.ts`, `src/hooks/useMixpanel.ts`

### 6. Sentry

- **Purpose**: Error tracking and performance monitoring
- **Usage**: Frontend error tracking and performance monitoring
- **Configuration**: Configured in `vite.config.ts` and `src/main.tsx`
- **Files**: `vite.config.ts`, `src/main.tsx`

## AI & Machine Learning

### 7. Google Gemini AI

- **Purpose**: AI video review, content analysis, and transcript generation
- **Usage**:
  - Video content review
  - Creator application evaluation
  - Content generation
  - Video transcript generation (for TikTok/Instagram)
- **Environment Variables**: `GEMINI_API_KEY`
- **Files**: `convex/node.ts`, `convex/generate.ts`, `convex/hooks.ts`, `convex/exp__creatorInsights.ts`

### 8. Groq (via OpenAI SDK)

- **Purpose**: AI text generation (OpenAI-compatible API)
- **Usage**: Alternative AI provider for text generation
- **Environment Variables**: `GROQ_API_KEY`
- **Files**: `convex/generate.ts`

## Transcription Services

### 9. Supadata

- **Purpose**: YouTube video transcription service
- **Usage**: Fetching transcripts for YouTube videos
- **API Endpoint**: `https://api.supadata.ai/v1/youtube/transcript`
- **Environment Variables**: `SUPADATA_API_KEY`
- **Files**: `convex/exp__creatorInsights.ts`

## Web Scraping & Data Extraction

### 10. Apify

- **Purpose**: Video downloads from social platforms and profile scraping
- **Usage**:
  - Downloading videos from TikTok, Instagram, YouTube
  - Scraping TikTok profiles for video lists
  - Fetching video comments
- **Environment Variables**: `APIFY_API_KEY`
- **Files**: `convex/socials.ts`, `convex/node.ts`

### 11. Firecrawl

- **Purpose**: Website scraping for campaign content extraction
- **Usage**:
  - Scraping websites for USPs (Unique Selling Points)
  - Extracting customer testimonials
- **Environment Variables**: `FIRECRAWL_API_KEY`
- **Files**: `convex/node.ts`

## Social Media APIs

### 12. TikTok API

- **Purpose**: OAuth, video tracking, analytics
- **Usage**:
  - Creator authentication via OAuth
  - Video tracking and analytics
  - User profile information
- **Environment Variables**:
  - `AUTH_TIKTOK_ID`
  - `AUTH_TIKTOK_SECRET`
- **API Endpoints**:
  - `https://open.tiktokapis.com/v2/oauth/token/`
  - `https://open.tiktokapis.com/v2/video/query/`
  - `https://open.tiktokapis.com/v2/user/info/`
- **Files**: `convex/auth.ts`, `convex/socials.ts`

### 13. Instagram Graph API

- **Purpose**: OAuth, video tracking, analytics
- **Usage**:
  - Creator authentication via OAuth
  - Video tracking and analytics
  - Media insights (views, likes, comments, shares)
- **Environment Variables**:
  - `AUTH_INSTAGRAM_ID`
  - `AUTH_INSTAGRAM_SECRET`
- **API Endpoints**:
  - `https://graph.instagram.com/access_token`
  - `https://graph.instagram.com/me/media`
  - `https://graph.instagram.com/v22.0/{mediaId}/insights`
- **Files**: `convex/auth.ts`, `convex/socials.ts`

### 14. YouTube Data API v3

- **Purpose**: OAuth, video tracking, analytics, comments
- **Usage**:
  - Creator authentication via OAuth
  - Video tracking and analytics
  - Channel information
  - Video comments
  - Playlist management
- **Environment Variables**: `YOUTUBE_API_KEY`
- **API Endpoints**:
  - `https://www.googleapis.com/youtube/v3/videos`
  - `https://www.googleapis.com/youtube/v3/channels`
  - `https://www.googleapis.com/youtube/v3/commentThreads`
  - `https://www.googleapis.com/youtube/v3/playlistItems`
- **Files**: `convex/auth.ts`, `convex/socials.ts`, `convex/node.ts`, `convex/exp__creatorInsights.ts`

## Video Processing

### 15. Remotion

- **Purpose**: Video rendering framework
- **Usage**:
  - Video composition and rendering
  - Video preview in browser
- **External Service**: Uses custom Remotion backend on Render.com
- **Files**: `src/components/Remotion/Composition.tsx`, `convex/creatoruploads.ts`

### 16. FFmpeg

- **Purpose**: Video processing utilities
- **Usage**: Client-side video processing
- **Files**: Used via `@ffmpeg/ffmpeg` package

## Video Discovery

### 17. TopYappers

- **Purpose**: Video discovery API
- **Usage**: Discovering trending videos across platforms
- **API Endpoint**: `https://www.topyappers.com/api/v1/videos`
- **Environment Variables**: `TOPYAPPERS_API_KEY`
- **Files**: `convex/topyappers.ts`

## Authentication & OAuth

### 18. Convex Auth

- **Purpose**: Authentication system
- **Usage**: Core authentication infrastructure
- **Files**: `convex/auth.ts`, `convex/auth.config.ts`

### 19. Google OAuth

- **Purpose**: Google/YouTube authentication
- **Usage**: OAuth provider for Google and YouTube login
- **Environment Variables**:
  - `AUTH_GOOGLE_ID`
  - `AUTH_GOOGLE_SECRET`
- **Files**: `convex/auth.ts`

### 20. TikTok OAuth

- **Purpose**: TikTok authentication
- **Usage**: OAuth provider for TikTok login
- **Environment Variables**:
  - `AUTH_TIKTOK_ID`
  - `AUTH_TIKTOK_SECRET`
- **Files**: `convex/auth.ts`

### 21. Instagram OAuth

- **Purpose**: Instagram authentication
- **Usage**: OAuth provider for Instagram login
- **Environment Variables**:
  - `AUTH_INSTAGRAM_ID`
  - `AUTH_INSTAGRAM_SECRET`
- **Files**: `convex/auth.ts`

## UI & Design

### 22. Dicebear API

- **Purpose**: Avatar generation service
- **Usage**: Generating user avatars and app logos
- **API Endpoints**:
  - `https://api.dicebear.com/9.x/shapes/svg`
  - `https://api.dicebear.com/9.x/lorelei/svg`
- **Files**: `convex/helpers.ts`

## Additional Services

### 23. Render.com

- **Purpose**: External Remotion video rendering service
- **Usage**: Custom backend for Remotion video rendering
- **API Endpoint**: `https://remotion-backend-tut2.onrender.com/render`
- **Files**: `convex/creatoruploads.ts`

## Complete Environment Variables List

```bash
# Backend
CONVEX_SITE_URL

# Payment Processing
STRIPE_SECRET_KEY
STRIPE_WEBHOOK_SECRET
STRIPE_AFFILIATE_SECRET_KEY

# Email
AUTH_RESEND_KEY
AUTH_EMAIL

# Analytics
MIXPANEL_TOKEN

# AI Services
GEMINI_API_KEY
GROQ_API_KEY

# Transcription
SUPADATA_API_KEY

# Web Scraping
APIFY_API_KEY
FIRECRAWL_API_KEY

# Social Media APIs
YOUTUBE_API_KEY
AUTH_TIKTOK_ID
AUTH_TIKTOK_SECRET
AUTH_GOOGLE_ID
AUTH_GOOGLE_SECRET
AUTH_INSTAGRAM_ID
AUTH_INSTAGRAM_SECRET

# Video Discovery
TOPYAPPERS_API_KEY

# Application URLs
HOST_URL
SITE_URL

# Environment
NODE_ENVIRONMENT

# Encryption
ENCRYPTION_KEY

# Sentry (configured in code)
# DSN: https://356648c869b2831c8ba8fe47198fdde9@o4509678469185536.ingest.de.sentry.io/4509684858224720
```

## Summary

**Total: 23 third-party services** integrated into the project, covering:

- Backend infrastructure (1)
- Payment processing (1)
- Email services (2)
- Analytics & monitoring (2)
- AI & ML services (2)
- Transcription (1)
- Web scraping (2)
- Social media APIs (3)
- Video processing (2)
- Video discovery (1)
- Authentication (4)
- UI/Design (1)
- Additional services (1)

## Notes

- **AssemblyAI** is listed in `package.json` but is not currently used in the codebase
- **OpenAI** package is installed but the project uses **Groq** (OpenAI-compatible API) instead
- Some services have multiple API endpoints or use cases (e.g., YouTube API for OAuth, analytics, and comments)
- Sentry DSN is hardcoded in `src/main.tsx` rather than using an environment variable
