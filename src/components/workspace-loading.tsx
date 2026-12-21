import { ProjectLogo } from "@/components/project-logo";

export function WorkspaceLoadingScreen({ overlay = false }: { overlay?: boolean }) {
  return (
    <main className={overlay ? "route-loading route-loading-overlay" : "route-loading"} role="status" aria-live="polite">
      <div className="route-loading-brand">
        <ProjectLogo className="brand-logo-loading" priority />
      </div>
      <span className="route-loading-copy">Opening your workspace…</span>
      <span className="route-loading-indicator" aria-hidden="true"><span /></span>
    </main>
  );
}
