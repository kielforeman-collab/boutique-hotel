import { useState, type TransitionStartFunction } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  issueComplimentaryVoucher,
  voidGiftVoucher,
} from "@/lib/services/adminVoucherAction";
import type { GiftVoucherRecord } from "@/lib/types/vouchers";

export function useGiftVouchers(
  initialGiftVouchers: GiftVoucherRecord[],
  startTransition: TransitionStartFunction
) {
  const router = useRouter();
  const [giftVouchers, setGiftVouchers] =
    useState<GiftVoucherRecord[]>(initialGiftVouchers);

  // --- Gift Voucher Form State ---
  const [voucherAmountDollars, setVoucherAmountDollars] = useState("250");
  const [voucherRecipientName, setVoucherRecipientName] = useState("");
  const [voucherRecipientEmail, setVoucherRecipientEmail] = useState("");
  const [voucherMessage, setVoucherMessage] = useState("");

  const handleIssueVoucher = (e: React.FormEvent) => {
    e.preventDefault();
    const amountCents = Math.round(Number(voucherAmountDollars) * 100);
    if (!Number.isFinite(amountCents) || amountCents < 2500) {
      toast.error("Minimum voucher value is CA$25.");
      return;
    }
    startTransition(async () => {
      const res = await issueComplimentaryVoucher({
        amountCents,
        recipientName: voucherRecipientName,
        recipientEmail: voucherRecipientEmail,
        personalMessage: voucherMessage,
        sendEmail: true,
      });
      if (!res.success || !res.voucher) {
        toast.error(res.error || "Could not issue voucher.");
        return;
      }
      setGiftVouchers((prev) => [res.voucher!, ...prev]);
      setVoucherRecipientName("");
      setVoucherRecipientEmail("");
      setVoucherMessage("");
      toast.success(`Issued gift voucher ${res.voucher.code}!`);
      router.refresh();
    });
  };

  const handleVoidVoucher = (id: string, code: string) => {
    if (!confirm(`Void gift voucher ${code}? It can no longer be redeemed.`)) {
      return;
    }
    startTransition(async () => {
      const res = await voidGiftVoucher(id);
      if (!res.success) {
        toast.error(res.error || "Could not void voucher.");
        return;
      }
      setGiftVouchers((prev) =>
        prev.map((v) => (v.id === id ? { ...v, status: "void" } : v))
      );
      toast.success(`Voucher ${code} voided.`);
      router.refresh();
    });
  };

  return {
    giftVouchers,
    voucherAmountDollars,
    setVoucherAmountDollars,
    voucherRecipientName,
    setVoucherRecipientName,
    voucherRecipientEmail,
    setVoucherRecipientEmail,
    voucherMessage,
    setVoucherMessage,
    handleIssueVoucher,
    handleVoidVoucher,
  };
}
