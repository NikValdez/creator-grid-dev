import { Outlet, createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_app/applications/_layout")({
  component: ApplicationLayout,
});

function ApplicationLayout() {
  return (
    <div className="min-h-screen bg-secondary dark:bg-black">
      <Outlet />
    </div>
  );
}
