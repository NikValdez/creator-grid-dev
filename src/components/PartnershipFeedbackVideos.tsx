import { FileVideo, Loader2, Play, Plus, Upload } from "lucide-react";
import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Id } from "@cvx/_generated/dataModel";
import StatusBadge from "./StatusBadge";
import { VideoFeedbackDetail } from "./VideoFeedbackDetail";
import { api } from "@cvx/_generated/api";
import { formatDistance } from "date-fns";
import { useAccount } from "@/state/useAccount";
import { useConvexMutation } from "@convex-dev/react-query";
import { useMutation } from "@tanstack/react-query";
import { usePaginatedQuery } from "convex/react";
import { useToast } from "@/components/ui/use-toast";
import { useUploadFiles } from "@xixixao/uploadstuff/react";

interface VideoVersion {
  id: Id<"creatorVideoVersion">;
  status: "draft" | "review" | "approved" | "needs_revision";
  videoUrl: string | Id<"_storage">;
}

interface VideoProject {
  projectId: Id<"creatorVideoProjects">;
  status: "draft" | "review" | "approved" | "needs_revision";
  title: string;
  versions: VideoVersion[];
  createdAt: number;
}

interface UploadResponse {
  storageId: Id<"_storage">;
}

interface PartnershipFeedbackVideosProps {
  contractId: Id<"creatorContracts">;
}

const ProjectBrowser = ({
  projects,
  selectedProjectId,
  onSelectProject,
  onCreateProject,
}: {
  projects: VideoProject[];
  selectedProjectId: string | null;
  onSelectProject: (project: VideoProject) => void;
  onCreateProject: () => void;
}) => {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-medium text-primary">Video Projects</h3>
        <button
          onClick={onCreateProject}
          className="inline-flex items-center px-3 py-2 text-sm font-medium text-primary bg-background border border-border rounded-lg hover:bg-accent hover:text-accent-foreground transition-colors"
        >
          <Plus className="h-4 w-4 mr-2" />
          New Project
        </button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
        {projects.map((project) => {
          const latestVersion = project.versions[project.versions.length - 1];
          const isSelected = selectedProjectId === project.projectId;

          return (
            <div
              key={project.projectId}
              onClick={() => {
                console.log(
                  "Clicking project:",
                  project.projectId,
                  project.title,
                  latestVersion.status,
                );
                onSelectProject(project);
              }}
              className={`block border border-border rounded-lg cursor-pointer transition-all duration-200 hover:shadow-lg hover:bg-accent/10 hover:border-primary/20 overflow-hidden ${
                isSelected ? "ring-2 ring-primary border-primary" : ""
              }`}
            >
              {/* Video Thumbnail - 90% of card */}
              <div className="relative aspect-[9/16] w-full">
                <video
                  src={latestVersion.videoUrl as string}
                  className="w-full h-full object-cover bg-secondary"
                  muted
                  loop
                  playsInline
                />
                <div className="absolute inset-0 flex items-center justify-center">
                  <div className="bg-black/60 rounded-full p-3">
                    <Play className="h-6 w-6 text-white" />
                  </div>
                </div>
                <div className="absolute top-2 right-2">
                  <StatusBadge status={latestVersion.status} />
                </div>
              </div>

              {/* Project Info - 10% of card */}
              <div className="p-3">
                <h4 className="font-medium text-primary text-sm line-clamp-2 mb-1">
                  {project.title}
                </h4>
                <div className="flex items-center justify-between text-xs text-primary/60">
                  <span>{project.versions.length}v</span>
                  <span>
                    {formatDistance(project.createdAt, new Date(), {
                      addSuffix: true,
                    }).replace(" ago", "")}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const PartnershipFeedbackVideos = ({
  contractId,
}: PartnershipFeedbackVideosProps) => {
  const { creatorId } = useAccount();
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { results: projects } = usePaginatedQuery(
    api.creator_internal_videos.getPaginatedCreatorVideoProjects,
    {
      contractId,
      accountType: creatorId ? "creator" : "founder",
    },
    {
      initialNumItems: 10,
    },
  );

  const generateUploadUrl = useConvexMutation(api.app.generateUploadUrl);

  const { mutateAsync: createProject } = useMutation({
    mutationFn: useConvexMutation(
      api.creator_internal_videos.createCreatorVideoProject,
    ),
  });

  const [selectedProject, setSelectedProject] = useState<VideoProject | null>(
    null,
  );
  const [showNewProjectForm, setShowNewProjectForm] = useState(false);
  const [newProjectTitle, setNewProjectTitle] = useState("");
  const [isCreatingProject, setIsCreatingProject] = useState(false);

  const { startUpload } = useUploadFiles(generateUploadUrl, {
    onUploadComplete: async (uploaded) => {
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
      try {
        const uploadResponse = uploaded[0].response as UploadResponse;

        await createProject({
          contractId,
          accountType: creatorId ? "creator" : "founder",
          videoStorageId: uploadResponse.storageId,
          title: newProjectTitle,
        });

        toast({
          title: "Project created",
          description: "Your video project has been created successfully",
        });

        setShowNewProjectForm(false);
        setNewProjectTitle("");
      } catch (error) {
        console.error("Error creating project:", error);
        toast({
          title: "Error creating project",
          description: "There was an error creating your project",
          variant: "destructive",
        });
      } finally {
        setIsCreatingProject(false);
      }
    },
    onUploadError: () => {
      toast({
        title: "Error uploading video",
        description: "There was an error uploading your video",
        variant: "destructive",
      });
      setIsCreatingProject(false);
    },
  });

  const handleSelectProject = (project: VideoProject) => {
    setSelectedProject(project);
  };

  const handleCreateProject = (files: File[]) => {
    if (!newProjectTitle.trim()) {
      toast({
        title: "Missing title",
        description: "Please provide a title for your project",
        variant: "destructive",
      });
      return;
    }

    if (files.length === 0) {
      toast({
        title: "No video selected",
        description: "Please select a video file to upload",
        variant: "destructive",
      });
      return;
    }

    setIsCreatingProject(true);
    startUpload(files);
  };

  // If a project is selected, show the video detail interface
  if (selectedProject) {
    return (
      <VideoFeedbackDetail
        project={selectedProject}
        onBack={() => setSelectedProject(null)}
      />
    );
  }

  // If no project is selected, show the project browser
  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between"></div>

      {/* New Project Form */}
      {showNewProjectForm && (
        <Card className="p-4">
          <div className="space-y-4">
            <div>
              <label className="text-sm font-medium text-primary">
                Project Title
              </label>
              <input
                type="text"
                value={newProjectTitle}
                onChange={(e) => setNewProjectTitle(e.target.value)}
                className="w-full mt-1 px-3 py-2 border border-border rounded-lg"
                placeholder="e.g., App Feature Showcase"
              />
            </div>

            <div>
              <label className="text-sm font-medium text-primary">
                Upload Video
              </label>
              <div className="mt-1 flex flex-col items-center justify-center rounded-lg border border-dashed border-border p-6">
                <Upload className="mb-2 h-8 w-8 text-primary/60" />
                <p className="mb-1 text-sm font-medium">Upload your video</p>
                <p className="mb-4 text-xs text-primary/60">
                  {!newProjectTitle.trim()
                    ? "Enter a project title to continue"
                    : "Select a video file to upload"}
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="video/*"
                  className="hidden"
                  onChange={async (e) => {
                    const files = Array.from(e.target.files || []);
                    if (files.length > 0) {
                      handleCreateProject(files);
                    }
                  }}
                />
                <Button
                  variant="outline"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isCreatingProject || !newProjectTitle.trim()}
                >
                  {isCreatingProject ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Creating...
                    </>
                  ) : (
                    <>
                      <Upload className="mr-2 h-4 w-4" />
                      Select Video
                    </>
                  )}
                </Button>
              </div>
            </div>

            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={() => setShowNewProjectForm(false)}
                disabled={isCreatingProject}
              >
                Cancel
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* Project Browser */}
      <ProjectBrowser
        projects={projects}
        selectedProjectId={null}
        onSelectProject={handleSelectProject}
        onCreateProject={() => setShowNewProjectForm(true)}
      />

      {projects.length === 0 && (
        <Card className="p-12 text-center">
          <FileVideo className="h-12 w-12 text-primary/60 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-primary mb-2">
            No video projects yet
          </h3>
          <p className="text-sm text-primary/60 mb-4">
            Create your first video project to start collaborating with
            timeline-specific feedback
          </p>
          <Button onClick={() => setShowNewProjectForm(true)}>
            <Plus className="h-4 w-4 mr-2" />
            Create First Project
          </Button>
        </Card>
      )}
    </div>
  );
};
