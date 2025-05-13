import { mockApps } from "@/data/mockData";

const AppLogo = ({ appId }: { appId: string }) => {
  const app = mockApps.find((a) => a.id === appId);
  if (!app) return null;

  return (
    <div className="flex items-center gap-2">
      <div
        className="h-6 w-6 text-primary"
        dangerouslySetInnerHTML={{ __html: app.logo }}
      />
      <span className="text-sm text-primary">{app.name}</span>
    </div>
  );
};

export default AppLogo;
