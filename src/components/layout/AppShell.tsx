import { ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { AppHeader } from "./AppHeader";
import { WelcomeModal } from "@/components/onboarding/WelcomeModal";
import { ProtocolHUD } from "@/components/hud/ProtocolHUD";

export function AppShell({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const showHud = pathname !== "/auth";
  return (
    <div className="min-h-screen flex flex-col w-full">
      <AppHeader />
      {showHud && <ProtocolHUD />}
      <main className="flex-1">{children}</main>
      <WelcomeModal />
    </div>
  );
}
