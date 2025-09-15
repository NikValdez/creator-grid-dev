import { Link, useLocation } from "@tanstack/react-router";
import { MoreHorizontal, Sparkles, User } from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";

import { ProfileSelector } from "./ProfileSelector";
import { ThemeSwitcher } from "@/components/ui/theme-switcher";

interface SocialAccount {
  id: string;
  platform: "instagram" | "youtube" | "tiktok";
  handle: string;
  followers: number;
  posts: number;
}

interface GrowSidebarProps {
  socialAccounts: SocialAccount[];
  selectedAccount: string;
  onAccountChange: (accountId: string) => void;
  hasConnectedAccounts: boolean;
}

export const GrowSidebar = ({
  socialAccounts,
  selectedAccount,
  onAccountChange,
  hasConnectedAccounts,
}: GrowSidebarProps) => {
  const location = useLocation();

  // Determine which menu item is active based on the current pathname
  const isProfileActive =
    location.pathname === "/grow" || location.pathname === "/grow/";
  const isContentProducerActive =
    location.pathname === "/grow/content-producer";
  console.log(isProfileActive, isContentProducerActive);

  return (
    <Sidebar variant="sidebar" collapsible="none" className="h-[100dvh]">
      <SidebarHeader className="p-4">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-3">
          Grow Studio
        </h2>
        <ProfileSelector
          socialAccounts={socialAccounts}
          selectedAccount={selectedAccount}
          onAccountChange={onAccountChange}
          hasConnectedAccounts={hasConnectedAccounts}
        />
      </SidebarHeader>

      <SidebarContent>
        {/* Profile Section */}
        <SidebarGroup>
          <SidebarGroupLabel>Profile</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton asChild>
                  <Link
                    to="/grow"
                    className={`${isProfileActive ? "bg-muted" : ""}`}
                  >
                    <User className="w-4 h-4" />
                    <span>My Profile</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        {/* AI Agents Section */}
        <SidebarGroup>
          <SidebarGroupLabel>AI Agents</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton asChild>
                  <Link
                    to="/grow/content-producer"
                    className={`${isContentProducerActive ? "bg-muted" : ""}`}
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>Content Producer</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton disabled>
                  <MoreHorizontal className="w-4 h-4" />
                  <span className="text-gray-500">
                    More agents coming soon...
                  </span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter className="p-4">
        <ThemeSwitcher />
      </SidebarFooter>
    </Sidebar>
  );
};
