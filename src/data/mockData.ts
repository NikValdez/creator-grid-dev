export interface App {
  id: string;
  name: string;
  logo: string; // SVG string for the logo
  description: string;
  budget?: {
    cpm: {
      min: number; // Minimum cost per thousand views
      max: number; // Maximum cost per thousand views
    };
    flatFeePerVideo: {
      min: number; // Minimum flat fee per video
      max: number; // Maximum flat fee per video
    };
  };
}

export interface Post {
  id: string;
  title: string;
  platform: "youtube" | "tiktok" | "instagram";
  views: number;
  likes: number;
  bookmarks: number;
  comments: number;
  earnings: number;
  date: string;
  status: "published" | "draft" | "scheduled";
  url: string;
  appId: string;
  creatorId: string;
  uploadDate: string;
  utmLink?: string;
}

export interface DashboardStats {
  monthlyEarnings: number;
  totalPosts: number;
  activeApps: number;
}

export type ContractStatus =
  | "active"
  | "pending"
  | "expired"
  | "paused"
  | "action_required"
  | "draft"
  | "rejected";

export interface Document {
  name: string;
  url: string;
  uploadedDate: string;
}

export interface Timeline {
  date: string;
  event: string;
  status: "completed" | "pending" | "upcoming";
}

export interface ContractTerms {
  flatFeePerVideo: number;
  perViewPayment: number;
  minimumViewsRequiredPerVideo: number;
  maximumPaymentCapPerVideo: number;
  territoryRights: string;
}

export interface Deliverables {
  requiredVideoCount: number;
  platforms: string[];
}

export interface FounderContact {
  name: string;
  email: string;
  phone: string;
}

export interface CreatorContact {
  name: string;
  email: string;
  phone: string;
}

export interface MonthPerformance {
  videosPosted: number;
  totalViews: number;
  totalEarnings: number;
}

export interface CurrentMonthPerformance extends MonthPerformance {
  remainingVideos: number;
}

export interface PreviousMonthPerformance extends MonthPerformance {
  month: string;
}

export interface Performance {
  currentMonth: CurrentMonthPerformance;
  previousMonths: PreviousMonthPerformance[];
}

export interface ActionRequired {
  type: "signature" | "content_brief";
  message: string;
  documents?: Document[];
  form?: {
    type: "text";
    placeholder: string;
  };
}

export interface MinimalCreator {
  id: string;
  name: string;
  profilePicture: string;
}

export interface Contract {
  status: ContractStatus;
  contractTerms: ContractTerms;
  deliverables: Deliverables;
  documents?: Document[];
  timeline?: Timeline[];
  founderContact: FounderContact;
  creatorContact: CreatorContact;
  creator: MinimalCreator;
  performance?: Performance;
  actionRequired?: ActionRequired;
  rejectionReason?: string;
}

export interface Creator {
  id: string;
  name: string;
  totalViews: number;
  followerCount: number;
  postCount: number;
  bio: string;
  profilePicture: string;
  email: string;
  phone: string;
  socialLinks: {
    youtube?: string;
    instagram?: string;
    tiktok?: string;
  };
}

export const mockApps: App[] = [
  {
    id: "1",
    name: "HealthyFit",
    description:
      "A revolutionary fitness app that combines AI-powered workout planning with personalized nutrition guidance.",
    budget: {
      cpm: {
        min: 10,
        max: 15,
      },
      flatFeePerVideo: {
        min: 40,
        max: 50,
      },
    },
    logo: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" class="w-6 h-6">
      <path d="M16 2H8C4.68629 2 2 4.68629 2 8v8c0 3.3137 2.68629 6 6 6h8c3.3137 0 6-2.6863 6-6V8c0-3.31371-2.6863-6-6-6z" stroke-width="2"/>
      <path d="M12 8v8M8 12h8" stroke-width="2" stroke-linecap="round"/>
    </svg>`,
  },
  {
    id: "2",
    name: "GameStream",
    description:
      "Next-gen game streaming platform with ultra-low latency and social features.",
    budget: {
      cpm: {
        min: 15,
        max: 20,
      },
      flatFeePerVideo: {
        min: 60,
        max: 70,
      },
    },
    logo: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" class="w-6 h-6">
      <path d="M12 14.5v2.5m-4-7v-2.5m8 2.5v-2.5m-4-2.5v-2.5" stroke-width="2" stroke-linecap="round"/>
      <path d="M3 12c0-7 9-7 9-7s9 0 9 7s-9 7-9 7s-9 0-9-7z" stroke-width="2"/>
    </svg>`,
  },
  {
    id: "3",
    name: "TaskMaster",
    description:
      "Smart productivity app that helps teams collaborate efficiently.",
    budget: {
      cpm: {
        min: 8,
        max: 12,
      },
      flatFeePerVideo: {
        min: 30,
        max: 40,
      },
    },
    logo: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" class="w-6 h-6">
      <path d="M9 12l2 2l4-4" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M21 12c0 4.9706-4.0294 9-9 9s-9-4.0294-9-9s4.0294-9 9-9s9 4.0294 9 9z" stroke-width="2"/>
    </svg>`,
  },
  {
    id: "4",
    name: "PostPro",
    description:
      "Professional-grade photo and video editing suite with AI-powered tools.",
    logo: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" class="w-6 h-6">
      <path d="M12 14.5v2.5m-4-7v-2.5m8 2.5v-2.5m-4-2.5v-2.5" stroke-width="2" stroke-linecap="round"/>
      <path d="M3 12c0-7 9-7 9-7s9 0 9 7s-9 7-9 7s-9 0-9-7z" stroke-width="2"/>
    </svg>`,
  },
  {
    id: "6",
    name: "FitFlow",
    description:
      "AI-powered fitness tracking and workout planning app with social features.",
    logo: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" class="w-6 h-6">
      <path d="M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10z" stroke-width="2"/>
      <path d="M8 14s1.5 2 4 2 4-2 4-2" stroke-width="2" stroke-linecap="round"/>
      <path d="M9 9h.01M15 9h.01" stroke-width="2" stroke-linecap="round"/>
    </svg>`,
  },
];

export const mockStats: DashboardStats = {
  monthlyEarnings: 15750,
  totalPosts: 24,
  activeApps: mockApps.length,
};

export const mockPosts: Post[] = [
  {
    id: "1",
    title: "this app changed my life ❤️",
    platform: "youtube",
    views: 45000,
    likes: 3200,
    bookmarks: 1200,
    comments: 456,
    earnings: 2500,
    date: "2024-03-15",
    status: "published",
    url: "https://youtube.com/watch?v=abc123",
    appId: "1",
    creatorId: "1",
    uploadDate: "2024-03-15T09:30:00Z",
    utmLink:
      "https://healthyfit.app/download?utm_source=youtube&utm_medium=influencer&utm_campaign=review_mar15",
  },
  {
    id: "2",
    title: "I LOVE THIS APP",
    platform: "tiktok",
    views: 120000,
    likes: 15000,
    bookmarks: 8500,
    comments: 890,
    earnings: 1800,
    date: "2024-03-12",
    status: "published",
    url: "https://tiktok.com/@user/video/123456",
    appId: "2",
    creatorId: "2",
    uploadDate: "2024-03-12T15:45:00Z",
    utmLink:
      "https://postpro.io/signup?utm_source=tiktok&utm_medium=influencer&utm_campaign=management_mar05",
  },
  {
    id: "3",
    title: "can't gatekeep this app anymore y'all",
    platform: "instagram",
    views: 67000,
    likes: 8900,
    bookmarks: 3400,
    comments: 342,
    earnings: 1200,
    date: "2024-03-10",
    status: "published",
    url: "https://instagram.com/p/abc123",
    appId: "3",
    creatorId: "3",
    uploadDate: "2024-03-10T11:20:00Z",
    utmLink:
      "https://taskmaster.app/pro?utm_source=instagram&utm_medium=influencer&utm_campaign=productivity_mar10",
  },
  {
    id: "4",
    title: "try @appname",
    platform: "youtube",
    views: 89000,
    likes: 6700,
    bookmarks: 2800,
    comments: 567,
    earnings: 3100,
    date: "2024-03-08",
    status: "published",
    url: "https://youtube.com/watch?v=def456",
    appId: "1",
    creatorId: "1",
    uploadDate: "2024-03-08T14:15:00Z",
    utmLink:
      "https://healthyfit.app/download?utm_source=youtube&utm_medium=influencer&utm_campaign=review_mar08",
  },
  {
    id: "5",
    title: "omg you guys have to try this",
    platform: "tiktok",
    views: 95000,
    likes: 12000,
    bookmarks: 5600,
    comments: 678,
    earnings: 1600,
    date: "2024-03-05",
    status: "published",
    url: "https://tiktok.com/@user/video/789012",
    appId: "2",
    creatorId: "2",
    uploadDate: "2024-03-05T17:30:00Z",
    utmLink:
      "https://postpro.io/signup?utm_source=tiktok&utm_medium=influencer&utm_campaign=management_mar05",
  },
];

export const mockContractsByStatus: Record<string, Contract> = {
  "1": {
    status: "active",
    contractTerms: {
      flatFeePerVideo: 500,
      perViewPayment: 0.01,
      minimumViewsRequiredPerVideo: 10000,
      maximumPaymentCapPerVideo: 2000,
      territoryRights: "Worldwide",
    },
    deliverables: {
      requiredVideoCount: 4,
      platforms: ["YouTube", "TikTok", "Instagram"],
    },
    documents: [
      {
        name: "Contract Agreement.pdf",
        url: "#",
        uploadedDate: "2024-01-15",
      },
      {
        name: "Brand Guidelines.pdf",
        url: "#",
        uploadedDate: "2024-01-15",
      },
    ],
    timeline: [
      {
        date: "2024-01-15",
        event: "Contract Start",
        status: "completed",
      },
      {
        date: "2024-02-15",
        event: "First Review",
        status: "pending",
      },
      {
        date: "2024-03-15",
        event: "Contract Renewal",
        status: "upcoming",
      },
    ],
    founderContact: {
      name: "John Smith",
      email: "john@healthyfit.com",
      phone: "+1 (555) 123-4567",
    },
    creatorContact: {
      name: "Sarah Johnson",
      email: "sarah@creator.com",
      phone: "+1 (555) 987-6543",
    },
    creator: {
      id: "1",
      name: "Sarah Johnson",
      profilePicture: "https://api.dicebear.com/7.x/avataaars/svg?seed=Sarah",
    },
    performance: {
      currentMonth: {
        videosPosted: 2,
        totalViews: 150000,
        totalEarnings: 3500,
        remainingVideos: 2,
      },
      previousMonths: [
        {
          month: "January 2024",
          videosPosted: 4,
          totalViews: 200000,
          totalEarnings: 4500,
        },
        {
          month: "December 2023",
          videosPosted: 4,
          totalViews: 180000,
          totalEarnings: 4000,
        },
      ],
    },
  },
  "2": {
    status: "pending",
    contractTerms: {
      flatFeePerVideo: 400,
      perViewPayment: 0.008,
      minimumViewsRequiredPerVideo: 8000,
      maximumPaymentCapPerVideo: 1500,
      territoryRights: "Worldwide",
    },
    deliverables: {
      requiredVideoCount: 3,
      platforms: ["YouTube", "TikTok"],
    },
    founderContact: {
      name: "Sarah Johnson",
      email: "sarah@gamestream.com",
      phone: "+1 (555) 234-5678",
    },
    creatorContact: {
      name: "Mike Chen",
      email: "mike@creator.com",
      phone: "+1 (555) 876-5432",
    },
    creator: {
      id: "2",
      name: "Mike Chen",
      profilePicture: "https://api.dicebear.com/7.x/avataaars/svg?seed=Mike",
    },
  },
  "3": {
    status: "action_required",
    actionRequired: {
      type: "content_brief",
      message: "Please fill out the content brief for your next video",
      form: {
        type: "text",
        placeholder: "Describe your video concept...",
      },
    },
    contractTerms: {
      flatFeePerVideo: 300,
      perViewPayment: 0.005,
      minimumViewsRequiredPerVideo: 5000,
      maximumPaymentCapPerVideo: 1000,
      territoryRights: "Worldwide",
    },
    deliverables: {
      requiredVideoCount: 2,
      platforms: ["TikTok"],
    },
    founderContact: {
      name: "Alex Brown",
      email: "alex@taskmaster.com",
      phone: "+1 (555) 345-6789",
    },
    creatorContact: {
      name: "Emma Davis",
      email: "emma@creator.com",
      phone: "+1 (555) 765-4321",
    },
    creator: {
      id: "3",
      name: "Emma Davis",
      profilePicture: "https://api.dicebear.com/7.x/avataaars/svg?seed=Emma",
    },
  },
  "4": {
    status: "expired",
    contractTerms: {
      flatFeePerVideo: 450,
      perViewPayment: 0.009,
      minimumViewsRequiredPerVideo: 9000,
      maximumPaymentCapPerVideo: 1800,
      territoryRights: "Worldwide",
    },
    deliverables: {
      requiredVideoCount: 3,
      platforms: ["YouTube", "Instagram"],
    },
    founderContact: {
      name: "Emily White",
      email: "emily@company.com",
      phone: "+1 (555) 456-7890",
    },
    creatorContact: {
      name: "Chris Anderson",
      email: "chris@creator.com",
      phone: "+1 (555) 654-3210",
    },
    creator: {
      id: "4",
      name: "Chris Anderson",
      profilePicture: "https://api.dicebear.com/7.x/avataaars/svg?seed=Chris",
    },
    performance: {
      currentMonth: {
        videosPosted: 1,
        totalViews: 50000,
        totalEarnings: 1200,
        remainingVideos: 2,
      },
      previousMonths: [
        {
          month: "January 2024",
          videosPosted: 3,
          totalViews: 160000,
          totalEarnings: 3800,
        },
      ],
    },
  },
  "5": {
    status: "rejected",
    rejectionReason: "Budget constraints",
    contractTerms: {
      flatFeePerVideo: 600,
      perViewPayment: 0.012,
      minimumViewsRequiredPerVideo: 12000,
      maximumPaymentCapPerVideo: 2500,
      territoryRights: "Worldwide",
    },
    deliverables: {
      requiredVideoCount: 5,
      platforms: ["YouTube", "TikTok", "Instagram"],
    },
    founderContact: {
      name: "David Lee",
      email: "david@startup.com",
      phone: "+1 (555) 567-8901",
    },
    creatorContact: {
      name: "Rachel Green",
      email: "rachel@creator.com",
      phone: "+1 (555) 543-2109",
    },
    creator: {
      id: "5",
      name: "Rachel Green",
      profilePicture: "https://api.dicebear.com/7.x/avataaars/svg?seed=Rachel",
    },
  },
  "6": {
    status: "rejected",
    rejectionReason: "Content mismatch",
    contractTerms: {
      flatFeePerVideo: 350,
      perViewPayment: 0.006,
      minimumViewsRequiredPerVideo: 6000,
      maximumPaymentCapPerVideo: 1200,
      territoryRights: "Worldwide",
    },
    deliverables: {
      requiredVideoCount: 2,
      platforms: ["TikTok"],
    },
    founderContact: {
      name: "Michelle Park",
      email: "michelle@company.com",
      phone: "+1 (555) 678-9012",
    },
    creatorContact: {
      name: "Steve Rogers",
      email: "steve@creator.com",
      phone: "+1 (555) 432-1098",
    },
    creator: {
      id: "6",
      name: "Steve Rogers",
      profilePicture: "https://api.dicebear.com/7.x/avataaars/svg?seed=Steve",
    },
    timeline: [
      {
        date: "2024-01-01",
        event: "Application Submitted",
        status: "completed",
      },
      {
        date: "2024-01-05",
        event: "Review Meeting",
        status: "completed",
      },
      {
        date: "2024-01-10",
        event: "Final Decision",
        status: "completed",
      },
    ],
  },
};

export const mockCreators: Creator[] = [
  {
    id: "1",
    name: "Sarah Johnson",
    totalViews: 2500000,
    followerCount: 500000,
    postCount: 15,
    bio: "Fitness enthusiast and tech reviewer. I help people find the best apps to achieve their health and wellness goals.",
    profilePicture: "https://api.dicebear.com/7.x/avataaars/svg?seed=Sarah",
    email: "sarah@creator.com",
    phone: "+1 (555) 123-4567",
    socialLinks: {
      youtube: "https://youtube.com/@sarahjohnson",
      instagram: "https://instagram.com/sarahjohnson",
      tiktok: "https://tiktok.com/@sarahjohnson",
    },
  },
  {
    id: "2",
    name: "Mike Chen",
    totalViews: 1800000,
    followerCount: 350000,
    postCount: 12,
    bio: "Gaming and tech content creator. Specializing in app reviews and gaming tutorials.",
    profilePicture: "https://api.dicebear.com/7.x/avataaars/svg?seed=Mike",
    email: "mike@creator.com",
    phone: "+1 (555) 234-5678",
    socialLinks: {
      youtube: "https://youtube.com/@mikechen",
      tiktok: "https://tiktok.com/@mikechen",
    },
  },
  {
    id: "3",
    name: "Emma Davis",
    totalViews: 3200000,
    followerCount: 750000,
    postCount: 20,
    bio: "Digital creator focused on productivity and lifestyle tech. Helping you work smarter, not harder.",
    profilePicture: "https://api.dicebear.com/7.x/avataaars/svg?seed=Emma",
    email: "emma@creator.com",
    phone: "+1 (555) 345-6789",
    socialLinks: {
      instagram: "https://instagram.com/emmadavis",
      tiktok: "https://tiktok.com/@emmadavis",
    },
  },
  {
    id: "4",
    name: "Sarah Wilson",
    totalViews: 1000000,
    followerCount: 200000,
    postCount: 10,
    bio: "Tech and lifestyle content creator. Sharing tips and tricks for a balanced life.",
    profilePicture: "https://api.dicebear.com/7.x/avataaars/svg?seed=Sarah",
    email: "sarah@creator.com",
    phone: "+1 (555) 456-7890",
    socialLinks: {
      instagram: "https://instagram.com/sarahwilson",
      tiktok: "https://tiktok.com/@sarahwilson",
    },
  },
];

export interface AppDashboardStats {
  totalPayoutAmount: number;
  activeCreators: number;
  totalVideosThisMonth: number;
}

export const mockAppStats: AppDashboardStats = {
  totalPayoutAmount: 25000,
  activeCreators: mockCreators.length,
  totalVideosThisMonth: 47,
};
