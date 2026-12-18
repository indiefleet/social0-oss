import { describe, expect, it } from "vitest";
import { buildMetadata, draftFromPost, emptyDraft } from "./payload";
import type { ComposerAccount } from "./types";

const acc = (id: string, platform: string): ComposerAccount => ({
  id,
  platform,
  platformUsername: id,
  profileImageUrl: null,
  isActive: true,
  isTwitterPremium: false,
  tokenExpired: false,
});
const accounts = [acc("yt", "youtube"), acc("ig", "instagram"), acc("x", "twitter_x")];

describe("per-network settings", () => {
  it("saves and restores YouTube, Instagram and X settings", () => {
    const draft = {
      ...emptyDraft(),
      accountIds: accounts.map((a) => a.id),
      youtubeTitle: "My video",
      youtube: { privacy: "unlisted" as const, madeForKids: false, tags: ["a", "b"] },
      instagram: { isTrialReel: false, firstComment: "#tags", collaborators: ["one", "two", "three", "four"] },
      x: { madeWithAi: false, paidPartnership: false, replySettings: "following" as const },
    };
    const metadata = buildMetadata({ draft, type: "video", accounts, partMediaIds: [[]], action: "schedule" });
    expect(metadata.youtube).toEqual({ title: "My video", privacy: "unlisted", madeForKids: false, tags: ["a", "b"] });
    expect(metadata.instagram).toEqual({
      ig: { isTrialReel: false, firstComment: "#tags", collaborators: ["one", "two", "three"] },
    });
    expect(metadata.x).toMatchObject({ replySettings: "following" });

    const back = draftFromPost(
      { id: "p", originalContent: "hi", scheduledAt: null, connectedAccountIds: draft.accountIds, media: [], metadata },
      accounts,
      { keepSchedule: false },
    );
    expect(back.youtube).toEqual(draft.youtube);
    expect(back.instagram.firstComment).toBe("#tags");
    expect(back.instagram.collaborators).toEqual(["one", "two", "three"]);
    expect(back.x.replySettings).toBe("following");
  });

  it("leaves made-for-kids to the channel default when unset", () => {
    const draft = { ...emptyDraft(), accountIds: ["yt"] };
    const metadata = buildMetadata({ draft, type: "video", accounts, partMediaIds: [[]], action: "now" });
    expect(metadata.youtube).toEqual({ privacy: "public" });
  });
});

describe("Mastodon settings", () => {
  it("saves them per account and restores them", () => {
    const masto = [acc("m", "mastodon")];
    const draft = {
      ...emptyDraft(),
      accountIds: ["m"],
      mastodon: { visibility: "unlisted" as const, contentWarning: " spoilers ", altTexts: {} },
    };
    const metadata = buildMetadata({ draft, type: "text", accounts: masto, partMediaIds: [[]], action: "schedule" });
    expect(metadata.mastodon).toEqual({ m: { visibility: "unlisted", contentWarning: "spoilers" } });
    const back = draftFromPost(
      { id: "p", originalContent: "hi", scheduledAt: null, connectedAccountIds: ["m"], media: [], metadata },
      masto,
      { keepSchedule: false },
    );
    expect(back.mastodon).toMatchObject({ visibility: "unlisted", contentWarning: "spoilers" });
  });
});

describe("Google Business settings", () => {
  it("saves them per location, dropping blanks, and restores them", () => {
    const gbp = [acc("g", "google_business")];
    const draft = {
      ...emptyDraft(),
      accountIds: ["g"],
      googleBusiness: { topicType: "EVENT" as const, title: "Sale", startDate: "2027-01-02", endDate: "2027-01-03", url: " " },
    };
    const metadata = buildMetadata({ draft, type: "text", accounts: gbp, partMediaIds: [[]], action: "schedule" });
    const saved = { topicType: "EVENT", title: "Sale", startDate: "2027-01-02", endDate: "2027-01-03" };
    expect(metadata.google_business).toEqual({ g: saved });
    const back = draftFromPost(
      { id: "p", originalContent: "hi", scheduledAt: null, connectedAccountIds: ["g"], media: [], metadata },
      gbp,
      { keepSchedule: false },
    );
    expect(back.googleBusiness).toEqual(saved);
  });
});
