import { useState } from "react";
import { toast } from "sonner";
import { Banner } from "@/components/app";
import { fetchApi } from "@/lib/fetch-api";
import { assignSafeRedirectUrl } from "@/lib/safe-external-url";

/** A renewal charge failed: send the user to the Dodo portal to fix the card. */
export function PaymentFailedBanner() {
  const [busy, setBusy] = useState(false);

  const openPortal = async () => {
    setBusy(true);
    try {
      const res = await fetchApi("/api/billing/portal", { method: "POST" });
      const data = (await res.json()) as { url?: string };
      if (res.ok && data.url && assignSafeRedirectUrl(data.url)) return;
      toast.error("Couldn't open the billing portal. Try again.");
    } catch {
      toast.error("Couldn't reach billing. Check your connection and try again.");
    }
    setBusy(false);
  };

  return (
    <Banner
      tier="blocking"
      title="Your last payment failed."
      className="mb-4"
      actions={
        <button
          type="button"
          onClick={openPortal}
          disabled={busy}
          className="inline-flex h-8 items-center rounded-lg bg-text px-3 text-[13px] font-semibold text-bg hover:opacity-90 disabled:opacity-60 touch:h-10"
        >
          Update card
        </button>
      }
    >
      Your plan is paused until the payment goes through.
    </Banner>
  );
}
