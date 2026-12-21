import { useState, type FormEvent, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, KeyRound, Loader2, Lock, RefreshCw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import Link from "@/components/AppLink";
import { DOCS_X_OWN_APP_URL } from "@/lib/docs-url";
import { Banner, StatusPill } from "@/components/app";
import {
  X_BYOK_UI_ENABLED,
  deleteXApp,
  getXAppState,
  retryXApp,
  saveXApp,
  updateXApp,
  xAppConnectUrl,
  xAppQueryKey,
  type XAppCredential,
  type XAppStatus,
} from "@/api/x-app";

const STATUS_PILL: Record<XAppStatus, { status: "healthy" | "failed" | "sign_in_expired"; label: string }> = {
  active: { status: "healthy", label: "Active" },
  invalid: { status: "failed", label: "Keys rejected" },
  no_credits: { status: "sign_in_expired", label: "Out of credits" },
  revoked: { status: "failed", label: "Revoked" },
};

const inputCls =
  "h-10 w-full rounded-xl border border-border bg-bg px-3 text-sm text-text placeholder:text-text-subtle focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30 touch:h-11";

type OwnXAppPanelProps = {
  /** The X account in the drawer; null in the connect dialog (connecting a new account). */
  accountId: string | null;
  canManage: boolean;
  canAccessBilling: boolean;
  billingHref: string;
  /** Where X sends the user back to after signing in. */
  returnTo: string;
  /** Sign back in through Social0's own X app (the existing reconnect link). */
  social0ReconnectHref?: string;
};

/**
 * "Use your own X app" (Agency): save the X developer app's OAuth 2.0 keys,
 * then sign this X account in through that app. X then bills the app's owner
 * directly. Renders nothing unless the feature is on (client and server).
 */
export function OwnXAppPanel(props: OwnXAppPanelProps) {
  const state = useQuery({
    queryKey: xAppQueryKey(props.accountId),
    queryFn: () => getXAppState(props.accountId),
    enabled: X_BYOK_UI_ENABLED,
    staleTime: 30_000,
  });

  if (!X_BYOK_UI_ENABLED) return null;
  if (state.isLoading) return null;
  if (state.isError || !state.data) {
    return (
      <p className="text-sm text-text-muted">
        Couldn't load your X app.{" "}
        <button
          type="button"
          onClick={() => void state.refetch()}
          className="underline underline-offset-2 hover:text-text"
        >
          Retry
        </button>
      </p>
    );
  }
  const data = state.data;
  if (!data.enabled) return null;

  if (!data.eligible) {
    return (
      <Collapsed>
      <div className="flex items-start gap-3 rounded-xl bg-bg-subtle px-3 py-2.5">
        <Lock className="mt-0.5 size-4 shrink-0 text-text-muted" aria-hidden />
        <div className="min-w-0 flex-1 space-y-1.5">
          <p className="text-sm font-medium text-text">Use your own X app</p>
          <p className="text-xs text-text-muted">
            Post to X through your own X developer app, billed to you by X. Part of
            the Agency plan.
          </p>
          {props.canAccessBilling ? (
            <Button asChild size="sm" variant="outline">
              <Link href={props.billingHref}>Upgrade to Agency</Link>
            </Button>
          ) : null}
        </div>
      </div>
      </Collapsed>
    );
  }

  return (
    <Collapsed defaultOpen={data.account?.xApp === "own"}>
      <EligiblePanel
        {...props}
        credential={data.credential}
        callbackUrl={data.callbackUrl}
        accountXApp={data.account?.xApp ?? null}
      />
    </Collapsed>
  );
}

/** Closed by default: most users post through Social0's X app and never need this. */
function Collapsed({ defaultOpen = false, children }: { defaultOpen?: boolean; children: ReactNode }) {
  return (
    <details open={defaultOpen}>
      <summary className="cursor-pointer text-xs font-medium text-text-muted hover:text-text">
        Advanced: post through your own X developer app
      </summary>
      <div className="mt-2">{children}</div>
    </details>
  );
}

function EligiblePanel({
  accountId,
  canManage,
  returnTo,
  social0ReconnectHref,
  credential,
  callbackUrl,
  accountXApp,
}: OwnXAppPanelProps & {
  credential: XAppCredential | null;
  callbackUrl: string;
  accountXApp: "own" | "social0" | null;
}) {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [confirmSwitch, setConfirmSwitch] = useState(false);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["connections", "x-app"] });

  const retry = useMutation({
    mutationFn: (id: string) => retryXApp(id),
    onSuccess: async (r) => {
      await refresh();
      toast.success(
        r.verified ? "X accepted your app's keys." : "Retrying with your X app. X will confirm on the next post.",
      );
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't check your X app."),
  });
  const remove = useMutation({
    mutationFn: (id: string) => deleteXApp(id),
    onSuccess: async () => {
      await refresh();
      toast.success("X app removed.");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't remove your X app."),
  });

  const usesOwn = accountXApp === "own";

  return (
    <div className="space-y-3 rounded-xl border border-border px-3 py-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium text-text">Use your own X app</p>
        {credential ? (
          <StatusPill
            status={STATUS_PILL[credential.status].status}
            label={STATUS_PILL[credential.status].label}
          />
        ) : null}
      </div>

      {accountId && accountXApp ? (
        <p className="text-xs text-text-muted">
          This account posts through{" "}
          <span className="font-medium text-text">
            {usesOwn ? "your own X app" : "Social0's X app"}
          </span>
          .
        </p>
      ) : null}

      {!credential ? (
        <p className="text-xs text-text-muted">
          Post through your own X developer app. X bills your app directly for each
          post and read on accounts connected through it, and Social0's own X limits
          don't apply to them.
        </p>
      ) : (
        <div className="space-y-1 text-sm">
          <p className="text-text">
            {credential.label} <span className="text-text-muted">·</span>{" "}
            <span className="font-mono text-text-muted">Key ****{credential.keyLast4}</span>
          </p>
          {credential.accountCount > 0 ? (
            <p className="text-xs text-text-muted">
              {credential.accountCount} X account{credential.accountCount === 1 ? "" : "s"} connected
              through it.
            </p>
          ) : null}
        </div>
      )}

      {credential && credential.status !== "active" ? (
        <Banner
          tier="blocking"
          title="X posts through your app are paused."
          actions={
            canManage ? (
              <Button size="sm" onClick={() => retry.mutate(credential.id)} disabled={retry.isPending}>
                {retry.isPending ? (
                  <Loader2 className="animate-spin motion-reduce:animate-none" aria-hidden />
                ) : (
                  <RefreshCw aria-hidden />
                )}
                Retry
              </Button>
            ) : undefined
          }
        >
          {credential.statusMessage}
        </Banner>
      ) : null}

      {canManage && (!credential || editing) ? (
        <XAppKeysForm
          credential={credential}
          onCancel={credential ? () => setEditing(false) : undefined}
          onSaved={async () => {
            setEditing(false);
            await refresh();
          }}
        />
      ) : null}

      {canManage && credential && !editing ? (
        <div className="flex flex-wrap gap-2">
          {credential.status === "active" ? (
            <Button asChild size="sm">
              <a
                href={xAppConnectUrl({
                  credentialId: credential.id,
                  accountId,
                  returnTo,
                })}
              >
                {accountId
                  ? usesOwn
                    ? "Reconnect"
                    : "Reconnect through my app"
                  : "Connect through my X app"}
              </a>
            </Button>
          ) : null}
          <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
            <KeyRound aria-hidden />
            Update keys
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => remove.mutate(credential.id)}
            disabled={remove.isPending || credential.accountCount > 0}
            title={
              credential.accountCount > 0
                ? "Switch the accounts using it back to Social0's X app first."
                : undefined
            }
          >
            <Trash2 aria-hidden />
            Remove
          </Button>
          {accountId && usesOwn && social0ReconnectHref ? (
            <Button size="sm" variant="ghost" onClick={() => setConfirmSwitch(true)}>
              Switch back to Social0's X app
            </Button>
          ) : null}
        </div>
      ) : null}

      <XAppSetupGuide callbackUrl={callbackUrl} defaultOpen={!credential} />

      {social0ReconnectHref ? (
        <SwitchBackDialog
          open={confirmSwitch}
          onOpenChange={setConfirmSwitch}
          href={social0ReconnectHref}
        />
      ) : null}
    </div>
  );
}

function XAppKeysForm({
  credential,
  onCancel,
  onSaved,
}: {
  credential: XAppCredential | null;
  onCancel?: () => void;
  onSaved: () => Promise<void>;
}) {
  const [label, setLabel] = useState(credential?.label ?? "");
  const [clientId, setClientId] = useState("");
  const [clientSecret, setClientSecret] = useState("");
  const [error, setError] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: async () => {
      const keys = {
        ...(label.trim() ? { label: label.trim() } : {}),
        clientId: clientId.trim(),
        clientSecret: clientSecret.trim(),
      };
      if (credential) return updateXApp(credential.id, keys);
      return { ...(await saveXApp(keys)), accountsToReconnect: 0 };
    },
    onSuccess: async (r) => {
      // Never keep a secret in memory longer than needed.
      setClientSecret("");
      setClientId("");
      await onSaved();
      if (r.accountsToReconnect > 0) {
        toast.warning(
          `Keys saved. ${r.accountsToReconnect} X account${r.accountsToReconnect === 1 ? "" : "s"} must reconnect through the new app.`,
        );
      } else {
        toast.success(
          r.verified ? "X accepted your app's keys." : "Keys saved. X will confirm them when you connect.",
        );
      }
    },
    onError: (e) => setError(e instanceof Error ? e.message : "Couldn't save your X app."),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!clientId.trim() || !clientSecret.trim()) {
      setError("Enter both the Client ID and the Client Secret.");
      return;
    }
    save.mutate();
  };

  return (
    <form onSubmit={submit} className="space-y-2.5" autoComplete="off">
      <label className="block space-y-1">
        <span className="text-xs font-medium text-text-muted">Name (optional)</span>
        <input
          className={inputCls}
          value={label}
          maxLength={60}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="My X app"
        />
      </label>
      <label className="block space-y-1">
        <span className="text-xs font-medium text-text-muted">OAuth 2.0 Client ID</span>
        <input
          className={inputCls}
          value={clientId}
          onChange={(e) => setClientId(e.target.value)}
          spellCheck={false}
          autoCapitalize="off"
          required
        />
      </label>
      <label className="block space-y-1">
        <span className="text-xs font-medium text-text-muted">OAuth 2.0 Client Secret</span>
        <input
          className={inputCls}
          type="password"
          value={clientSecret}
          onChange={(e) => setClientSecret(e.target.value)}
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="new-password"
          required
        />
      </label>
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={save.isPending}>
          {save.isPending ? (
            <Loader2 className="animate-spin motion-reduce:animate-none" aria-hidden />
          ) : null}
          {save.isPending ? "Checking with X…" : credential ? "Save new keys" : "Save keys"}
        </Button>
        {onCancel ? (
          <Button type="button" size="sm" variant="outline" onClick={onCancel} disabled={save.isPending}>
            Cancel
          </Button>
        ) : null}
      </div>
    </form>
  );
}

/** Steps checked against docs.x.com (OAuth 2.0 authorization code, Developer Console). */
function XAppSetupGuide({ callbackUrl, defaultOpen }: { callbackUrl: string; defaultOpen: boolean }) {
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(callbackUrl);
      toast.success("Callback URL copied.");
    } catch {
      toast.error("Couldn't copy. Select the URL and copy it.");
    }
  };
  return (
    <details className="group text-sm" open={defaultOpen}>
      <summary className="cursor-pointer text-xs font-medium text-text-muted hover:text-text">
        How to set up your X app
      </summary>
      <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-xs text-text-muted">
        <li>
          Open the X Developer Console at{" "}
          <a
            href="https://console.x.com"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-0.5 underline underline-offset-2 hover:text-text"
          >
            console.x.com
            <ExternalLink className="size-3" aria-hidden />
          </a>
          , then <span className="font-medium text-text">Apps</span> and{" "}
          <span className="font-medium text-text">Create app</span> (Pay Per Use). Or pick an app you
          have.
        </li>
        <li>
          Add X API credits under <span className="font-medium text-text">Billing</span> and{" "}
          <span className="font-medium text-text">Credits</span>. X bills your app for every post and
          read.
        </li>
        <li>
          Open the app's <span className="font-medium text-text">Settings</span>. Set App permissions to{" "}
          <span className="font-medium text-text">Read and write and Direct message</span> and Type of
          app to <span className="font-medium text-text">Web app, automated app or bot</span>.
        </li>
        <li>
          Paste this exact Callback URI / redirect URL, add your website URL, and save:
          <span className="mt-1 flex items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded-md bg-bg-subtle px-2 py-1 font-mono text-[11px] text-text">
              {callbackUrl}
            </code>
            <Button type="button" size="sm" variant="outline" onClick={() => void copy()}>
              Copy
            </Button>
          </span>
        </li>
        <li>
          On the app's <span className="font-medium text-text">Keys &amp; Tokens</span> tab, copy the{" "}
          <span className="font-medium text-text">OAuth 2.0 Client ID and Client Secret</span> (not the
          OAuth 1.0a keys) and save them here.
        </li>
        <li>
          Click Connect through my X app. On X, tick I trust this app and authorize it.
        </li>
      </ol>
      <a
        href={DOCS_X_OWN_APP_URL}
        target="_blank"
        rel="noreferrer"
        className="mt-2 inline-flex items-center gap-0.5 text-xs text-text-muted underline underline-offset-2 hover:text-text"
      >
        Full step-by-step guide
        <ExternalLink className="size-3" aria-hidden />
      </a>
    </details>
  );
}

function SwitchBackDialog({
  open,
  onOpenChange,
  href,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  href: string;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Switch back to Social0's X app?</DialogTitle>
          <DialogDescription>
            You will sign in to X again, and this account will post through Social0's X app
            instead of yours. Social0's X limits then apply to it again. Scheduled posts stay
            scheduled.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button asChild>
            <a href={href}>Switch and sign in to X</a>
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
