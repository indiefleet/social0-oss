import { useId, useRef, useState, type FormEvent } from "react";
import { Navigate } from "react-router-dom";
import { Loader2, X } from "lucide-react";
import { MarketingPageLayout } from "@/components/landing/MarketingPageLayout";
import { SeoHead } from "@/components/seo/SeoHead";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useSession } from "@/lib/auth-client";
import { signInUrl } from "@/lib/sign-in-url";
import { cn } from "@/lib/utils";
import {
  FEEDBACK_ENDPOINT,
  FEEDBACK_KINDS,
  FEEDBACK_MAX_LENGTH,
  SCREENSHOT_MAX_BYTES,
  SCREENSHOT_MAX_EDGE,
  SCREENSHOT_QUALITY,
  buildFeedbackPayload,
  feedbackErrorMessage,
  feedbackGate,
  kindCopy,
  pageFromReferrer,
  type FeedbackKind,
} from "@/lib/feedback";

/** Downscale to 1600px max edge and re-encode as JPEG. */
async function downscaleImage(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, SCREENSHOT_MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no canvas");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", SCREENSHOT_QUALITY);
}

const FIELD_CLASS =
  "w-full rounded-xl border border-input bg-bg px-4 py-2.5 text-sm text-text outline-none transition-[color,box-shadow] placeholder:text-text-muted focus:border-accent focus:ring-2 focus:ring-accent/20 aria-invalid:border-destructive aria-invalid:ring-destructive/20";

export default function FeedbackPage() {
  const { data: session, isPending } = useSession();
  const gate = feedbackGate(
    { isPending, hasUser: Boolean(session?.user) },
    signInUrl,
  );

  return (
    <MarketingPageLayout showCta={false}>
      <SeoHead
        title="Send feedback"
        description="Send feedback to the Social0 team."
        path="/feedback"
        robots={{ index: false, follow: false }}
      />
      <div className="mx-auto w-full max-w-xl px-4 py-12 sm:py-16">
        {gate.state === "redirect" ? (
          <Navigate to={gate.to} replace />
        ) : gate.state === "loading" ? (
          <div className="flex min-h-[40vh] items-center justify-center" role="status">
            <Loader2 className="h-5 w-5 animate-spin text-text-muted" aria-hidden />
            <span className="sr-only">Loading</span>
          </div>
        ) : (
          <FeedbackForm email={session?.user?.email ?? ""} />
        )}
      </div>
    </MarketingPageLayout>
  );
}

function FeedbackForm({ email }: { email: string }) {
  const [kind, setKind] = useState<FeedbackKind>("bug");
  const [message, setMessage] = useState("");
  const [screenshot, setScreenshot] = useState<string | null>(null);
  const [website, setWebsite] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const textId = useId();
  const errorId = useId();
  const copy = kindCopy(kind);

  async function onFile(file: File | undefined) {
    if (!file) return;
    setError(null);
    if (!file.type.startsWith("image/")) {
      setError("Please choose an image file.");
      return;
    }
    try {
      const dataUrl = await downscaleImage(file);
      if (dataUrl.length * 0.75 > SCREENSHOT_MAX_BYTES) {
        setError("That screenshot is too large (2 MB max).");
        return;
      }
      setScreenshot(dataUrl);
    } catch {
      setError("We could not read that image.");
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (sending) return;
    const built = buildFeedbackPayload({
      kind,
      message,
      email,
      page: pageFromReferrer(document.referrer, window.location.origin),
      version: import.meta.env.VITE_APP_BUILD_ID ?? "",
      platform: navigator.userAgent,
      screenshot,
      website,
    });
    if (!built.ok) {
      setError(built.error);
      return;
    }
    setSending(true);
    setError(null);
    try {
      const res = await fetch(FEEDBACK_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(built.payload),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(feedbackErrorMessage(res.status, data.error));
        return;
      }
      setSent(true);
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
    } finally {
      setSending(false);
    }
  }

  function reset() {
    setMessage("");
    setScreenshot(null);
    setKind("bug");
    setError(null);
    setSent(false);
  }

  if (sent) {
    return (
      <div className="rounded-2xl border border-border bg-bg-elevated p-8 text-center" role="status">
        <h1 className="text-2xl font-semibold tracking-tight text-text">Thanks, it&apos;s in.</h1>
        <p className="mt-2 text-sm text-text-muted">
          If it&apos;s a bug, you&apos;ll hear back when it&apos;s fixed.
        </p>
        <Button className="mt-6" variant="outline" size="lg" onClick={reset}>
          Send another
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-6">
      <header>
        <h1 className="text-3xl font-semibold tracking-tight text-text">Send feedback</h1>
        <p className="mt-2 text-sm text-text-muted">
          Found a bug or want something added? Tell us here. We read every message.
        </p>
      </header>

      <div role="radiogroup" aria-label="Type of feedback" className="flex flex-wrap gap-2">
        {FEEDBACK_KINDS.map((k) => {
          const selected = k.kind === kind;
          return (
            <button
              key={k.kind}
              type="button"
              role="radio"
              aria-checked={selected}
              tabIndex={selected ? 0 : -1}
              onClick={() => setKind(k.kind)}
              onKeyDown={(e) => {
                const i = FEEDBACK_KINDS.findIndex((x) => x.kind === kind);
                const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
                if (!step) return;
                e.preventDefault();
                const next = FEEDBACK_KINDS[(i + step + FEEDBACK_KINDS.length) % FEEDBACK_KINDS.length];
                setKind(next.kind);
                (e.currentTarget.parentElement?.children[FEEDBACK_KINDS.indexOf(next)] as HTMLElement | undefined)?.focus();
              }}
              className={cn(
                "inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40",
                selected
                  ? "border-text bg-text text-bg"
                  : "border-border bg-bg-elevated text-text-muted hover:border-text-subtle hover:text-text",
              )}
            >
              {k.chip}
            </button>
          );
        })}
      </div>

      <div className="space-y-2">
        <Label htmlFor={textId}>{copy.label}</Label>
        <textarea
          id={textId}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder={copy.placeholder}
          maxLength={FEEDBACK_MAX_LENGTH}
          rows={7}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className={cn(FIELD_CLASS, "min-h-40 resize-y")}
        />
      </div>

      <p className="text-sm text-text">We&apos;ll reply to {email}</p>

      <div className="space-y-2">
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="sr-only"
          id={`${textId}-file`}
          onChange={(e) => void onFile(e.target.files?.[0])}
        />
        {screenshot ? (
          <div className="inline-flex items-start gap-2">
            <img
              src={screenshot}
              alt="Screenshot preview"
              className="max-h-32 rounded-lg border border-border"
            />
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Remove screenshot"
              onClick={() => setScreenshot(null)}
            >
              <X />
            </Button>
          </div>
        ) : (
          <Button type="button" variant="outline" size="lg" onClick={() => fileRef.current?.click()}>
            Add screenshot
          </Button>
        )}
      </div>

      {/* Honeypot: real users never see or fill this. */}
      <input
        type="text"
        name="website"
        value={website}
        onChange={(e) => setWebsite(e.target.value)}
        tabIndex={-1}
        aria-hidden="true"
        autoComplete="off"
        style={{ position: "absolute", left: "-9999px", width: 1, height: 1, opacity: 0 }}
      />

      {error ? (
        <p id={errorId} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}

      <div className="space-y-3">
        <p className="text-xs text-text-muted">
          Sent with: your account email, browser and app version.
        </p>
        <Button type="submit" size="lg" disabled={sending} aria-busy={sending}>
          {sending ? <Loader2 className="animate-spin" aria-hidden /> : null}
          {sending ? "Sending" : "Send"}
        </Button>
      </div>
    </form>
  );
}
