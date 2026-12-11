"use client";

import { useState } from "react";
import { toast } from "sonner";
import { saveAdminHotelSettings } from "@/lib/services/adminSettingsAction";
import type {
  PublicHotelSettings,
  SecretHints,
} from "@/lib/types/payments";
import type { TabKey } from "./settings/settingsTypes";
import { useTaxItems } from "./settings/useTaxItems";
import { useTestEmail } from "./settings/useTestEmail";
import { useVaultSecrets } from "./settings/useVaultSecrets";
import BrandingTab from "./settings/BrandingTab";
import EmailTab from "./settings/EmailTab";
import MethodsTab from "./settings/MethodsTab";
import PolicyTab from "./settings/PolicyTab";
import SettingsHeader from "./settings/SettingsHeader";
import SettingsTabs from "./settings/SettingsTabs";
import SquareTab from "./settings/SquareTab";
import TaxesTab from "./settings/TaxesTab";

interface AdminSettingsClientProps {
  initialSettings: PublicHotelSettings;
  defaultWebhookOrigin: string;
}

export default function AdminSettingsClient({
  initialSettings,
  defaultWebhookOrigin,
}: AdminSettingsClientProps) {
  const [activeTab, setActiveTab] = useState<TabKey>("square");
  const [settings, setSettings] =
    useState<PublicHotelSettings>(initialSettings);
  const [secretHints, setSecretHints] = useState<SecretHints>(
    initialSettings.secret_hints || {}
  );
  const [savingSettings, setSavingSettings] = useState(false);

  const computedWebhookEndpoint = `${defaultWebhookOrigin.replace(/\/$/, "")}/api/webhooks/square`;

  const vault = useVaultSecrets({ settings, setSettings, setSecretHints });
  const tax = useTaxItems({ settings, setSettings });
  const email = useTestEmail({ initialSettings });

  const handleSavePublicSettings = async () => {
    try {
      setSavingSettings(true);
      const { secret_hints: _unused, ...payload } = settings;
      void _unused;
      const res = await saveAdminHotelSettings(payload);
      if (res.success) {
        toast.success("Settings saved and applied immediately.");
      } else {
        toast.error(res.error || "Could not save settings.");
      }
    } catch {
      toast.error("Unexpected error saving settings.");
    } finally {
      setSavingSettings(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-8 pb-20">
      <SettingsHeader
        settings={settings}
        savingSettings={savingSettings}
        handleSavePublicSettings={handleSavePublicSettings}
      />

      <SettingsTabs activeTab={activeTab} setActiveTab={setActiveTab} />

      {/* TAB 1: SQUARE CREDENTIALS */}
      {activeTab === "square" && (
        <SquareTab
          settings={settings}
          setSettings={setSettings}
          secretHints={secretHints}
          computedWebhookEndpoint={computedWebhookEndpoint}
          vault={vault}
        />
      )}

      {/* TAB 2: CURRENCY, TAXES & FEES */}
      {activeTab === "taxes" && (
        <TaxesTab settings={settings} setSettings={setSettings} tax={tax} />
      )}

      {/* TAB 3: DEPOSIT & CANCELLATION POLICY */}
      {activeTab === "policy" && (
        <PolicyTab settings={settings} setSettings={setSettings} />
      )}

      {/* TAB 4: PAYMENT METHODS */}
      {activeTab === "methods" && (
        <MethodsTab settings={settings} setSettings={setSettings} />
      )}

      {/* TAB 5: BRANDING & CONTACT */}
      {activeTab === "branding" && (
        <BrandingTab settings={settings} setSettings={setSettings} />
      )}

      {/* TAB: TRANSACTIONAL EMAIL */}
      {activeTab === "email" && (
        <EmailTab
          settings={settings}
          setSettings={setSettings}
          secretHints={secretHints}
          vault={vault}
          email={email}
        />
      )}
    </div>
  );
}
