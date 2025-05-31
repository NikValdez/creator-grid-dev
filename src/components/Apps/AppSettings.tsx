import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Id } from "~/convex/_generated/dataModel";
import { Upload } from "lucide-react";
import { User } from "~/types";
import { api } from "~/convex/_generated/api";
import { useConvexMutation } from "@convex-dev/react-query";
import { useDebouncedCallback } from "use-debounce";
import { useMutation } from "@tanstack/react-query";
import { useUploadFiles } from "@xixixao/uploadstuff/react";

interface AppSettingsProps {
  user: User;
  appId: Id<"apps">;
}

export function AppSettings({ user, appId }: AppSettingsProps) {
  const { mutateAsync: updateUserImage } = useMutation({
    mutationFn: useConvexMutation(api.app.updateUserImage),
  });
  const { mutateAsync: removeUserImage } = useMutation({
    mutationFn: useConvexMutation(api.app.removeUserImage),
  });
  const { mutateAsync: updateApp } = useMutation({
    mutationFn: useConvexMutation(api.apps.updateApp),
  });
  const generateUploadUrl = useConvexMutation(api.app.generateUploadUrl);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { startUpload } = useUploadFiles(generateUploadUrl, {
    onUploadComplete: async (uploaded) => {
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
      await updateUserImage({
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        imageId: (uploaded[0].response as any).storageId,
      });
    },
  });

  const currentApp = user.appsList.find((app) => app._id === appId);
  const [appDetails, setAppDetails] = useState({
    description: currentApp?.description ?? "",
    website: currentApp?.website ?? "",
    iosAppStoreLink: currentApp?.iosAppStoreLink ?? "",
    androidAppStoreLink: currentApp?.androidAppStoreLink ?? "",
  });

  const debouncedUpdateApp = useDebouncedCallback(
    async (updates: typeof appDetails) => {
      if (appId) {
        await updateApp({
          appId,
          ...updates,
        });
      }
    },
    1000,
  );

  // Update appDetails when currentApp data changes
  useEffect(() => {
    if (currentApp) {
      setAppDetails({
        description: currentApp.description ?? "",
        website: currentApp.website ?? "",
        iosAppStoreLink: currentApp.iosAppStoreLink ?? "",
        androidAppStoreLink: currentApp.androidAppStoreLink ?? "",
      });
    }
  }, [currentApp]);

  return (
    <div className="flex h-full w-full flex-col gap-6">
      {/* Avatar */}
      <div className="flex w-full flex-col items-start rounded-lg border border-border bg-card">
        <div className="flex w-full items-start justify-between rounded-lg p-6">
          <div className="flex flex-col gap-2">
            <h2 className="text-xl font-medium text-primary">Your Avatar</h2>
            <p className="text-sm font-normal text-primary/60">
              This is your avatar. It will be displayed on your profile.
            </p>
          </div>
          <label
            htmlFor="avatar_field"
            className="group relative flex cursor-pointer overflow-hidden rounded-full transition active:scale-95"
          >
            {user.avatarUrl ? (
              <img
                src={user.avatarUrl}
                className="h-20 w-20 rounded-full object-cover"
                alt={user.name ?? user.email}
              />
            ) : (
              <div className="h-20 w-20 rounded-full bg-gradient-to-br from-purple-400 from-10% via-pink-300 to-red-500" />
            )}
            <div className="absolute z-10 hidden h-full w-full items-center justify-center bg-primary/40 group-hover:flex">
              <Upload className="h-6 w-6 text-secondary" />
            </div>
          </label>
          <input
            ref={fileInputRef}
            id="avatar_field"
            type="file"
            accept="image/*"
            className="peer sr-only"
            required
            tabIndex={user ? -1 : 0}
            onChange={async (event) => {
              if (!event.target.files) {
                return;
              }
              const files = Array.from(event.target.files);
              if (files.length === 0) {
                return;
              }
              startUpload(files);
            }}
          />
        </div>
        <div className="flex min-h-14 w-full items-center justify-between rounded-lg rounded-t-none border-t border-border bg-secondary px-6 dark:bg-card">
          <p className="text-sm font-normal text-primary/60">
            Click on the avatar to upload a custom one from your files.
          </p>
          {user.avatarUrl && (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => {
                removeUserImage({});
              }}
            >
              Reset
            </Button>
          )}
        </div>
      </div>

      {/* App Details */}
      <div className="flex w-full flex-col items-start rounded-lg border border-border bg-card">
        <div className="flex flex-col gap-2 p-6">
          <h2 className="text-xl font-medium text-primary">App Details</h2>
          <p className="text-sm font-normal text-primary/60">
            Manage your app's information and links
          </p>
        </div>

        <div className="flex w-full flex-col gap-4 p-6 pt-0">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="description"
              className="text-sm font-medium text-primary"
            >
              Description
            </label>
            <textarea
              id="description"
              className="min-h-[100px] w-full rounded-md border border-border bg-transparent p-3 text-sm text-primary outline-none focus:border-primary"
              placeholder="Describe your app..."
              value={appDetails.description}
              onChange={(e) => {
                const newDetails = {
                  ...appDetails,
                  description: e.target.value,
                };
                setAppDetails(newDetails);
                debouncedUpdateApp(newDetails);
              }}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="website"
              className="text-sm font-medium text-primary"
            >
              Website
            </label>
            <input
              type="url"
              id="website"
              className="w-full rounded-md border border-border bg-transparent p-3 text-sm text-primary outline-none focus:border-primary"
              placeholder="https://your-app-website.com"
              value={appDetails.website}
              onChange={(e) => {
                const newDetails = { ...appDetails, website: e.target.value };
                setAppDetails(newDetails);
                debouncedUpdateApp(newDetails);
              }}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="iosAppStoreLink"
              className="text-sm font-medium text-primary"
            >
              iOS App Store Link
            </label>
            <input
              type="url"
              id="iosAppStoreLink"
              className="w-full rounded-md border border-border bg-transparent p-3 text-sm text-primary outline-none focus:border-primary"
              placeholder="https://apps.apple.com/app/your-app"
              value={appDetails.iosAppStoreLink}
              onChange={(e) => {
                const newDetails = {
                  ...appDetails,
                  iosAppStoreLink: e.target.value,
                };
                setAppDetails(newDetails);
                debouncedUpdateApp(newDetails);
              }}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="androidAppStoreLink"
              className="text-sm font-medium text-primary"
            >
              Android Play Store Link
            </label>
            <input
              type="url"
              id="androidAppStoreLink"
              className="w-full rounded-md border border-border bg-transparent p-3 text-sm text-primary outline-none focus:border-primary"
              placeholder="https://play.google.com/store/apps/details?id=your.app"
              value={appDetails.androidAppStoreLink}
              onChange={(e) => {
                const newDetails = {
                  ...appDetails,
                  androidAppStoreLink: e.target.value,
                };
                setAppDetails(newDetails);
                debouncedUpdateApp(newDetails);
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
