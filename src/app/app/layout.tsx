import { Sidebar } from "@/components/shell/sidebar";
import { MobileDock } from "@/components/shell/mobile-dock";
import { MobileHeader } from "@/components/shell/mobile-header";
import { BackgroundEngines } from "@/components/shell/engines";
import { WelcomeTour } from "@/components/onboarding/welcome-tour";
import { WhatsNewHost } from "@/components/onboarding/whats-new";
import { NamePrompt } from "@/components/onboarding/name-prompt";
import { FrameUnlocker, FramesDialog } from "@/components/iglu/frames-dialog";
import { IgluDialog, IgluGate } from "@/components/iglu/iglu";
import { TradingGate } from "@/components/shell/trading-gate";
import { MusicHost } from "@/components/music/music-host";
import { VoicePanel } from "@/components/voice/voice";
import { PageTransition, WallpaperLayer } from "@/components/shell/wallpaper-layer";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="app-backdrop relative min-h-dvh">
      <WallpaperLayer />
      <div className="noise pointer-events-none fixed inset-0 opacity-60" aria-hidden />
      <div className="bg-grid pointer-events-none fixed inset-0 [mask-image:radial-gradient(ellipse_at_top,black,transparent_70%)]" aria-hidden />
      <div className="relative mx-auto flex max-w-[1600px] gap-6 px-4 sm:px-6 lg:p-4">
        <Sidebar />
        <main id="main" className="min-w-0 flex-1 pb-[calc(7rem+var(--music-h,0px))] lg:py-4 lg:pr-2 lg:pb-[calc(2.5rem+var(--music-h,0px))]">
          <MobileHeader />
          <PageTransition>
            <TradingGate>
              <IgluGate>{children}</IgluGate>
            </TradingGate>
          </PageTransition>
        </main>
      </div>
      <MobileDock />
      <BackgroundEngines />
      <WelcomeTour />
      <WhatsNewHost />
      <NamePrompt />
      <MusicHost />
      <IgluDialog />
      <FramesDialog />
      <FrameUnlocker />
      <VoicePanel />
    </div>
  );
}
