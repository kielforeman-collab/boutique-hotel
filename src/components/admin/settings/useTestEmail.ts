import { useState } from "react";
import { toast } from "sonner";
import { sendAdminTestEmail } from "@/lib/services/adminSettingsAction";
import type { PublicHotelSettings } from "@/lib/types/payments";

export function useTestEmail({
  initialSettings,
}: {
  initialSettings: PublicHotelSettings;
}) {
  const [testEmailRecipient, setTestEmailRecipient] = useState(
    initialSettings.contact_email || ""
  );
  const [sendingTestEmail, setSendingTestEmail] = useState(false);

  const handleSendTestEmail = async () => {
    if (!testEmailRecipient.trim()) {
      toast.warning("Enter a recipient email address first.");
      return;
    }
    try {
      setSendingTestEmail(true);
      const res = await sendAdminTestEmail(testEmailRecipient.trim());
      if (!res.success) {
        toast.error(res.error || "Test email failed.");
        return;
      }
      toast.success(
        res.status === "sent"
          ? `Test email delivered via Resend to ${testEmailRecipient.trim()}.`
          : `Test email recorded in local Outbox for ${testEmailRecipient.trim()}.`
      );
    } finally {
      setSendingTestEmail(false);
    }
  };

  return {
    testEmailRecipient,
    setTestEmailRecipient,
    sendingTestEmail,
    handleSendTestEmail,
  };
}
