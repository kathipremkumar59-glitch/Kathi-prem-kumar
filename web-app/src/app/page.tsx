"use client";

import { AdminPanel } from "@/components/AdminPanel";
import { CodeHelperPanel } from "@/components/CodeHelperPanel";
import { CreditsBillingPanel } from "@/components/CreditsBillingPanel";
import { FileStudioPanel } from "@/components/FileStudioPanel";
import { ImageStudioPanel } from "@/components/ImageStudioPanel";
import { WorkspaceShell } from "@/components/WorkspaceShell";

export default function HomePage() {
  return (
    <WorkspaceShell
      renderImagesTab={({ settings, lang, onCreditsUpdated }) => (
        <ImageStudioPanel
          settings={settings}
          lang={lang}
          onCreditsUpdated={onCreditsUpdated}
        />
      )}
      renderFilesTab={({ settings, lang, onCreditsUpdated }) => (
        <FileStudioPanel
          settings={settings}
          lang={lang}
          onCreditsUpdated={onCreditsUpdated}
        />
      )}
      renderCodeTab={({ settings, lang, model, onCreditsUpdated }) => (
        <CodeHelperPanel
          settings={settings}
          lang={lang}
          model={model}
          onCreditsUpdated={onCreditsUpdated}
        />
      )}
      renderBillingTab={({ user, settings, lang, onUserRefresh }) => (
        <CreditsBillingPanel
          user={user}
          settings={settings}
          lang={lang}
          onUserRefresh={onUserRefresh}
        />
      )}
      renderAdminTab={({ settings, onSettingsUpdated }) => (
        <AdminPanel
          settings={settings}
          onSettingsUpdated={onSettingsUpdated}
        />
      )}
    />
  );
}
