import { useState } from "react";
import { toast } from "sonner";
import {
  saveAdminSquareSecrets,
  testSquareConnection,
} from "@/lib/services/adminSettingsAction";
import type {
  PublicHotelSettings,
  SquareEnvironmentMode,
} from "@/lib/types/payments";
import type {
  SetSecretHints,
  SetSettings,
  SquareLocationOption,
} from "./settingsTypes";

export function useVaultSecrets({
  settings,
  setSettings,
  setSecretHints,
}: {
  settings: PublicHotelSettings;
  setSettings: SetSettings;
  setSecretHints: SetSecretHints;
}) {
  // Write-only secret input fields (never pre-populated from server)
  const [sandboxToken, setSandboxToken] = useState("");
  const [sandboxWebhookKey, setSandboxWebhookKey] = useState("");
  const [prodToken, setProdToken] = useState("");
  const [prodWebhookKey, setProdWebhookKey] = useState("");
  const [resendApiKey, setResendApiKey] = useState("");
  const [savingSecrets, setSavingSecrets] = useState(false);
  const [testingEnv, setTestingEnv] = useState<SquareEnvironmentMode | null>(
    null
  );
  const [locationsByEnv, setLocationsByEnv] = useState<
    Record<SquareEnvironmentMode, SquareLocationOption[]>
  >({
    sandbox: [],
    production: [],
  });

  const handleSaveVaultSecrets = async () => {
    if (!sandboxToken && !sandboxWebhookKey && !prodToken && !prodWebhookKey) {
      toast.info("Enter at least one Square secret key to update in Vault.");
      return;
    }

    try {
      setSavingSecrets(true);
      const res = await saveAdminSquareSecrets({
        sandbox_access_token: sandboxToken || undefined,
        sandbox_webhook_signature_key: sandboxWebhookKey || undefined,
        production_access_token: prodToken || undefined,
        production_webhook_signature_key: prodWebhookKey || undefined,
      });

      if (res.success) {
        if (res.secretHints) {
          setSecretHints(res.secretHints);
        }
        setSandboxToken("");
        setSandboxWebhookKey("");
        setProdToken("");
        setProdWebhookKey("");
        toast.success(
          `Encrypted ${res.updatedCount} secret(s) securely in Supabase Vault.`
        );
      } else {
        toast.error(res.error || "Failed to save secrets to Supabase Vault.");
      }
    } catch {
      toast.error("Unexpected error saving Vault secrets.");
    } finally {
      setSavingSecrets(false);
    }
  };

  const handleTestConnection = async (env: SquareEnvironmentMode) => {
    try {
      setTestingEnv(env);
      const typedToken = env === "production" ? prodToken : sandboxToken;
      const res = await testSquareConnection({
        environment: env,
        accessToken: typedToken || undefined,
      });

      if (!res.success || !res.locations) {
        toast.error(res.error || `Square ${env} connection failed.`);
        return;
      }

      setLocationsByEnv((prev) => ({ ...prev, [env]: res.locations! }));
      if (res.locations.length > 0) {
        const firstActive =
          res.locations.find((l) => l.status === "ACTIVE") || res.locations[0];
        if (env === "sandbox" && !settings.square_sandbox_location_id) {
          setSettings((prev) => ({
            ...prev,
            square_sandbox_location_id: firstActive.id,
          }));
        }
        if (env === "production" && !settings.square_production_location_id) {
          setSettings((prev) => ({
            ...prev,
            square_production_location_id: firstActive.id,
          }));
        }
      }

      toast.success(
        `Connected to Square ${env}! Loaded ${res.locations.length} location(s).`
      );
    } finally {
      setTestingEnv(null);
    }
  };

  const copyToClipboard = async (text: string) => {
    await navigator.clipboard.writeText(text);
    toast.success("Copied webhook URL to clipboard.");
  };

  const handleSaveResendSecret = async () => {
    if (!resendApiKey.trim()) {
      toast.warning("Enter a Resend API key first.");
      return;
    }
    try {
      setSavingSecrets(true);
      const res = await saveAdminSquareSecrets({
        resend_api_key: resendApiKey.trim(),
      });
      if (!res.success) {
        toast.error(res.error || "Failed to save Resend API key.");
        return;
      }
      if (res.secretHints) setSecretHints(res.secretHints);
      setResendApiKey("");
      toast.success("Resend API key encrypted and saved in Vault.");
    } finally {
      setSavingSecrets(false);
    }
  };

  return {
    sandboxToken,
    setSandboxToken,
    sandboxWebhookKey,
    setSandboxWebhookKey,
    prodToken,
    setProdToken,
    prodWebhookKey,
    setProdWebhookKey,
    resendApiKey,
    setResendApiKey,
    savingSecrets,
    testingEnv,
    locationsByEnv,
    handleSaveVaultSecrets,
    handleTestConnection,
    copyToClipboard,
    handleSaveResendSecret,
  };
}
