export const templateBrief = `# Content Goals
We're looking for creators to:
- Create engaging content showcasing our app's key features
- Share authentic experiences using our app
- Help build brand awareness and drive app installs

# Content Guidelines

## What Works Well
- Tutorial-style content showing how to use specific features
- Before/after transformations or results
- Day-in-the-life content incorporating our app
- Authentic testimonials and user experiences
- Quick tips and tricks for getting the most out of the app

## Content Examples
1. [INSERT LINK]
2. [INSERT LINK]
3. [INSERT LINK]

## Tone & Style
- Authentic and relatable
- Educational but entertaining
- Professional yet approachable
- Positive and solution-focused

## Do's
- Demonstrate actual app features and functionality
- Share personal experiences and results
- Include clear call-to-actions for app installation
- Maintain high production quality
- Show app interface clearly when relevant

## Don'ts
- No misleading claims or false promises
- Avoid negative comparisons with competitors
- Don't share sensitive user information
- No inappropriate or offensive content
- Don't make medical/financial claims unless verified

# Posting Guidelines
- Tag our official accounts
- Use the following hashtags: [INSERT HASHTAGS]
- Post during peak engagement hours (specific to your timezone)

# Key Messaging Points
- Main value proposition: [Your app's main benefit]
- Target audience: [Who benefits most from your app]
- Key differentiators: [What makes your app unique]
- Current user testimonials: [If available]

We're excited to see what you create!`;

export const challengeTemplateBrief = `# Challenge Campaign Brief

## Challenge Overview
Create content that showcases our app in a creative and engaging way! This is an open challenge where creators earn based on their video performance.

## Challenge Requirements
To be eligible for payment, your content must:
- Include at least one clear app screenshot with our logo visible
- Show actual usage of our app in action
- Be posted on approved platforms only
- Include required hashtags and mentions

## Content Ideas That Perform Well
- App transformation videos (before/after)
- Feature tutorials with your own twist
- Day-in-the-life content featuring our app
- Creative challenges using our app's features
- User experience stories and testimonials

## Payment Structure
- You earn $[X] CPM (per 1,000 views) for eligible content
- AI automatically verifies posts against requirements
- Payments processed monthly based on verified views
- You can challenge AI decisions for manual review

## Posting Guidelines
### Required Elements:
- Tag our official accounts: [INSERT HANDLES]
- Use hashtags: [INSERT HASHTAGS]
- Include app screenshots or interface footage
- Mention key benefit: [INSERT MAIN VALUE PROP]

### Content Standards:
- High production quality
- Authentic and genuine tone
- No misleading claims
- Professional presentation
- Clear audio and visuals

## Success Tips
1. Post during peak hours for your audience
2. Engage with comments to boost performance
3. Create content that encourages shares
4. Focus on educational value while entertaining
5. Show real results and experiences

Ready to take on the challenge? Let's create something amazing together!`;

export const getTemplateBrief = (
  campaignType: "CiR" | "influencer" | "challenge",
) => {
  return campaignType === "challenge" ? challengeTemplateBrief : templateBrief;
};

export const getTemplateCreatorCriteria = () => [
  {
    title: "Creator Brief Alignment",
    description:
      "How well does the creator's content style and approach align with our campaign brief and brand guidelines?",
    weight: 70,
  },
  {
    title: "Content Quality & Production Value",
    description:
      "Evaluate the visual quality, editing skills, audio clarity, and overall production value of submitted videos.",
    weight: 30,
  },
];
