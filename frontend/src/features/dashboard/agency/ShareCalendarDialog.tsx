import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  createCalendarShareLink,
  getCalendarShareLink,
  revokeCalendarShareLink,
} from "@/api/agency";
import { Toggle, useDashboardPath } from "@/components/app";
import Link from "@/components/AppLink";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const EXPIRY: { value: string; label: string }[] = [
  { value: "", label: "Never" },
  { value: "7", label: "In 7 days" },
  { value: "30", label: "In 30 days" },
  { value: "90", label: "In 90 days" },
];

const KEY = ["calendar-share-link"];

/** Read-only calendar link for clients (Agency). One live link per workspace. */
export function ShareCalendarDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const dash = useDashboardPath();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: KEY, queryFn: getCalendarShareLink, enabled: open });
  const link = q.data?.ok ? q.data.link : null;
  // Starts from the live link's setting until the user flips it.
  const [draftsChoice, setIncludeDrafts] = useState<boolean | null>(null);
  const includeDrafts = draftsChoice ?? link?.includeDrafts ?? false;
  const [expiry, setExpiry] = useState("");

  const url = link ? `${window.location.origin}/calendar/share/${link.token}` : null;
  const copy = async (u: string) => {
    try {
      await navigator.clipboard.writeText(u);
      toast.success("Calendar link copied");
    } catch {
      toast.info(u);
    }
  };

  const create = useMutation({
    mutationFn: () =>
      createCalendarShareLink({ includeDrafts, expiresInDays: expiry ? Number(expiry) : null }),
    onSuccess: async (res) => {
      if (!res.ok) return toast.error(res.error);
      qc.setQueryData(KEY, { ok: true, link: res.link });
      await copy(`${window.location.origin}/calendar/share/${res.link.token}`);
    },
    onError: () => toast.error("Couldn't create the link. Try again."),
  });
  const revoke = useMutation({
    mutationFn: revokeCalendarShareLink,
    onSuccess: (res) => {
      if (!res.ok) return toast.error(res.error);
      qc.setQueryData(KEY, { ok: true, link: null });
      toast.success("Link turned off");
    },
  });
  const busy = create.isPending || revoke.isPending;
  const error = q.data && !q.data.ok ? q.data.error : null;

  return (
    <Dialog open={open} onOpenChange={(v) => !busy && onOpenChange(v)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Share calendar</DialogTitle>
          <DialogDescription>
            Anyone with the link sees this workspace's calendar, read only. Your name and logo
            show instead of Social0.
          </DialogDescription>
        </DialogHeader>

        {q.isLoading ? <p className="text-sm text-text-muted">Loading…</p> : null}
        {error ? (
          <p className="text-sm text-text-muted">
            {error === "Forbidden" ? "Only workspace admins can share the calendar." : error}{" "}
            {error !== "Forbidden" ? (
              <Link href={dash("billing")} className="text-accent hover:underline">
                See Agency
              </Link>
            ) : null}
          </p>
        ) : null}

        {q.data?.ok ? (
          <div className="flex flex-col gap-4">
            {url ? (
              <div className="flex items-center gap-2">
                <input
                  readOnly
                  value={url}
                  aria-label="Calendar link"
                  onFocus={(e) => e.currentTarget.select()}
                  className="h-9 min-w-0 flex-1 rounded-lg border border-border bg-bg-subtle px-3 text-xs text-text"
                />
                <Button variant="outline" size="sm" onClick={() => void copy(url)}>
                  Copy
                </Button>
              </div>
            ) : null}
            {link ? (
              <p className="text-xs text-text-muted">
                {link.includeDrafts ? "Shows drafts. " : "Drafts hidden. "}
                {link.expiresAt
                  ? `Stops working ${new Date(link.expiresAt).toLocaleDateString()}.`
                  : "Never expires."}
              </p>
            ) : null}
            <Toggle
              checked={includeDrafts}
              onCheckedChange={setIncludeDrafts}
              label="Include drafts"
              description="Drafts with a planned time show dashed."
            />
            <label className="flex items-center justify-between gap-3 text-sm text-text">
              Link expires
              <select
                value={expiry}
                onChange={(e) => setExpiry(e.target.value)}
                className="h-8 rounded-lg border border-border bg-bg-elevated px-2 text-sm text-text"
              >
                {EXPIRY.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        ) : null}

        {q.data?.ok ? (
          <DialogFooter>
            {link ? (
              <Button variant="ghost" disabled={busy} onClick={() => revoke.mutate()}>
                Turn link off
              </Button>
            ) : null}
            <Button
              disabled={busy}
              onClick={() => create.mutate()}
              title={link ? "The current link stops working" : undefined}
            >
              {link ? "New link" : "Create and copy link"}
            </Button>
          </DialogFooter>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
