import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Instagram, Youtube } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import { Button } from "@/components/ui/button";
import { Link } from "@tanstack/react-router";
import { Settings } from "lucide-react";
import { TikTokIcon } from "@/components/Generic/PlatformIcon";

interface SocialAccount {
  id: string;
  platform: "instagram" | "youtube" | "tiktok";
  handle: string;
  followers: number;
  posts: number;
}

interface ProfileSelectorProps {
  socialAccounts: SocialAccount[];
  selectedAccount: string;
  onAccountChange: (accountId: string) => void;
  hasConnectedAccounts: boolean;
}

const getPlatformIcon = (platform: string) => {
  switch (platform) {
    case "instagram":
      return <Instagram className="w-5 h-5 text-pink-500" />;
    case "youtube":
      return <Youtube className="w-5 h-5 text-red-500" />;
    case "tiktok":
      return <TikTokIcon className="w-5 h-5" />;
    default:
      return null;
  }
};

const formatNumber = (num: number) => {
  return new Intl.NumberFormat("en-US", { notation: "compact" }).format(num);
};

export const ProfileSelector = ({
  socialAccounts,
  selectedAccount,
  onAccountChange,
  hasConnectedAccounts,
}: ProfileSelectorProps) => {
  if (!hasConnectedAccounts) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Connect Social Media Account</CardTitle>
          <p className="text-sm text-gray-600 dark:text-gray-400">
            Connect your social media accounts to get personalized AI insights
            and content hooks
          </p>
        </CardHeader>
        <CardContent>
          <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-4">
            <div className="flex items-start gap-3">
              <Settings className="w-5 h-5 text-blue-600 dark:text-blue-400 mt-0.5" />
              <div className="flex-1">
                <h3 className="font-medium text-blue-900 dark:text-blue-100 mb-1">
                  Connect Your Social Accounts
                </h3>
                <p className="text-sm text-blue-700 dark:text-blue-300 mb-3">
                  To get AI insights and hooks that match your unique style, you
                  need to connect your Instagram, YouTube, or TikTok accounts
                  first.
                </p>
                <Link to="/dashboard/settings">
                  <Button size="sm" className="bg-blue-600 hover:bg-blue-700">
                    <Settings className="w-4 h-4 mr-2" />
                    Connect Social Accounts
                  </Button>
                </Link>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Select value={selectedAccount} onValueChange={onAccountChange}>
      <SelectTrigger className="w-full">
        <SelectValue placeholder="Select a social media account" />
      </SelectTrigger>
      <SelectContent>
        {socialAccounts.map((account) => (
          <SelectItem key={account.id} value={account.id}>
            <div className="flex items-center gap-3">
              {getPlatformIcon(account.platform)}
              <div className="flex flex-col">
                <span className="font-medium">{account.handle}</span>
                <span className="text-xs text-gray-500 dark:text-gray-400">
                  {formatNumber(account.followers)} followers • {account.posts}{" "}
                  posts
                </span>
              </div>
            </div>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
};
