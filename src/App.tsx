import { useState } from "react";
import { OwnerAvatarModal } from "./components/OwnerAvatarModal";
import { PracticeView } from "./components/PracticeView";
import { ProgressView } from "./components/ProgressView";
import { ScenariosView } from "./components/ScenariosView";
import { TopNav } from "./components/TopNav";
import { VocabularyView } from "./components/VocabularyView";
import { CompanionProvider, useCompanion } from "./context/CompanionContext";
import { AppTab } from "./types";

function AppShell() {
  const [activeTab, setActiveTab] = useState<AppTab>("practice");
  const { openOwnerModal } = useCompanion();

  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col">
      <TopNav activeTab={activeTab} onSelectTab={setActiveTab} />

      <main className="flex-1">
        {activeTab === "practice" && (
          <PracticeView onNavigate={setActiveTab} />
        )}
        {activeTab === "scenarios" && (
          <ScenariosView onStartScenario={setActiveTab} />
        )}
        {activeTab === "vocabulary" && <VocabularyView />}
        {activeTab === "progress" && (
          <ProgressView onNavigate={setActiveTab} />
        )}
      </main>

      <footer className="border-t border-line bg-surface">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 min-h-[48px] flex items-center justify-between gap-4 text-xs text-ink-muted">
          <span>奶蛙教英语</span>
          <button
            type="button"
            onClick={openOwnerModal}
            className="min-h-[44px] px-2 inline-flex items-center text-ink-secondary hover:text-ink font-medium transition-colors whitespace-nowrap"
          >
            Owner Settings
          </button>
        </div>
      </footer>

      <OwnerAvatarModal />
    </div>
  );
}

export default function App() {
  return (
    <CompanionProvider>
      <AppShell />
    </CompanionProvider>
  );
}
