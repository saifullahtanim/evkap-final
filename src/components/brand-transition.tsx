"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { ProjectLogo } from "@/components/project-logo";
import { WorkspaceLoadingScreen } from "@/components/workspace-loading";

type BrandTransitionContextValue = {
  showWorkspaceLoading: () => void;
  hideWorkspaceLoading: () => void;
};

const BrandTransitionContext = createContext<BrandTransitionContextValue | null>(null);

export function BrandTransitionProvider({ children }: { children: ReactNode }) {
  const [isVisible, setIsVisible] = useState(true);
  const [isWorkspaceLoading, setIsWorkspaceLoading] = useState(false);
  const timeoutRef = useRef<number | null>(null);
  const showWorkspaceLoading = useCallback(() => {
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    setIsVisible(false);
    setIsWorkspaceLoading(true);
  }, []);
  const hideWorkspaceLoading = useCallback(() => setIsWorkspaceLoading(false), []);

  useEffect(() => {
    timeoutRef.current = window.setTimeout(() => {
      timeoutRef.current = null;
      setIsVisible(false);
    }, 500);
    return () => {
      if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current);
    };
  }, []);

  return (
    <BrandTransitionContext.Provider value={{ showWorkspaceLoading, hideWorkspaceLoading }}>
      {children}
      {isWorkspaceLoading
        ? <WorkspaceLoadingScreen overlay />
        : isVisible && (
        <div className="brand-transition" role="status" aria-label="EVkap is loading">
          <div className="brand-transition-content">
            <div className="brand-transition-lockup">
              <ProjectLogo className="brand-logo-transition" priority />
            </div>
            <span className="brand-transition-loader" aria-hidden="true"><span /></span>
          </div>
        </div>
      )}
    </BrandTransitionContext.Provider>
  );
}

export function useBrandTransition() {
  const transition = useContext(BrandTransitionContext);
  if (!transition) {
    throw new Error("useBrandTransition must be used within BrandTransitionProvider.");
  }
  return transition;
}
