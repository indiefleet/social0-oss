/**
 * The worker's own checks before it publishes and the status it writes after:
 * a queue message must match real rows, and a late or duplicate delivery must
 * never demote a publication another run owns.
 */
import { describe, expect, it, vi } from "vitest";
import { assertPublishJobAuthorized, parsePublishPlatformJob } from "../src/validate-job";
import { recordPlatformResult, trackPlatformPhase } from "../src/job-progress-db";
import type { Sql } from "../src/db";
import type { PublishPlatformJob } from "../src/types";

const id = (n: number) => `${n}1111111-1111-4111-8111-111111111111`;
const job: PublishPlatformJob = {
  postId: id(1),
  userId: "u1",
  publicationId: id(2),
  connectedAccountId: id(3),
  platform: "linkedin",
  trackingId: id(4),
};
const env = {} as Env;

/** Canned rows chosen by what the statement reads or writes. */
function fakeSql(answers: {
  demoted?: unknown[];
  current?: string;
  counts?: { total: number; published: number; failed: number };
  owned?: boolean;
  tracked?: boolean;
}) {
  const statements: { text: string; values: unknown[] }[] = [];
  const sql = vi.fn(async (strings: TemplateStringsArray, ...values: unknown[]) => {
    const text = strings.join("?").replace(/\s+/g, " ").trim();
    statements.push({ text, values });
    if (text.startsWith("SELECT 1 AS ok FROM posts")) return answers.owned === false ? [] : [{ ok: 1 }];
    if (text.startsWith("SELECT 1 AS ok FROM publish_jobs")) return answers.tracked === false ? [] : [{ ok: 1 }];
    if (text.startsWith("UPDATE post_publications")) return answers.demoted ?? [{ id: "x" }];
    if (text.startsWith("SELECT status")) return [{ status: answers.current }];
    if (text.startsWith("SELECT COUNT")) return [answers.counts];
    if (text.startsWith("SELECT last_error")) return [{ last_error: "token expired" }];
    if (text.startsWith("SELECT total")) return [{ total: answers.counts?.total }];
    return [];
  }) as unknown as Sql;
  const find = (prefix: string) => statements.filter((s) => s.text.startsWith(prefix));
  return { sql, statements, find };
}

describe("parsePublishPlatformJob", () => {
  it("keeps only the known fields", () => {
    expect(parsePublishPlatformJob({ ...job, extra: "x" })).toEqual(job);
    expect(parsePublishPlatformJob({ ...job, trackingId: null })).not.toHaveProperty("trackingId");
  });
  it.each([
    { postId: "1; DROP TABLE posts" },
    { publicationId: 5 },
    { connectedAccountId: undefined },
    { userId: undefined },
    { platform: "myspace" },
    { trackingId: "abc" },
  ])("rejects %o", (bad) => {
    expect(parsePublishPlatformJob({ ...job, ...bad })).toBeNull();
  });
});

describe("assertPublishJobAuthorized", () => {
  it("accepts rows the user owns and rejects foreign ones", async () => {
    expect(await assertPublishJobAuthorized(env, job, fakeSql({}).sql)).toBeNull();
    expect(await assertPublishJobAuthorized(env, job, fakeSql({ owned: false }).sql)).toBe(
      "Publication not found for user",
    );
    expect(await assertPublishJobAuthorized(env, job, fakeSql({ tracked: false }).sql)).toBe(
      "Invalid tracking job",
    );
  });

  it("writes nothing for an unauthorized job", async () => {
    const db = fakeSql({ owned: false });
    await recordPlatformResult(env, job, false, "boom", { sql: db.sql });
    await trackPlatformPhase(env, job, "uploading", "…", { sql: db.sql });
    expect(db.statements.every((s) => s.text.startsWith("SELECT"))).toBe(true);
  });
});

describe("recordPlatformResult", () => {
  const record = async (success: boolean, answers: Parameters<typeof fakeSql>[0]) => {
    const db = fakeSql(answers);
    await recordPlatformResult(env, job, success, "msg", { sql: db.sql, skipAuth: true });
    return db;
  };

  it("leaves a row another run is publishing completely alone", async () => {
    const db = await record(false, { demoted: [], current: "publishing" });
    expect(db.find("UPDATE posts")).toHaveLength(0);
    expect(db.find("INSERT")).toHaveLength(0);
    expect(db.find("UPDATE publish_jobs")).toHaveLength(0);
  });

  it.each([
    [{ total: 2, published: 2, failed: 0 }, "published", null],
    [{ total: 2, published: 1, failed: 1 }, "partial", "token expired"],
    [{ total: 2, published: 0, failed: 2 }, "failed", "token expired"],
  ])("closes the post from its rows %o", async (counts, status, reason) => {
    const db = await record(counts.failed === 0, { counts });
    expect(db.find("UPDATE posts")[0]!.values.slice(0, 2)).toEqual([status, reason]);
    const jobUpdate = db.find("UPDATE publish_jobs")[0]!;
    expect(jobUpdate.values.slice(1, 3)).toEqual([counts.published, counts.failed]);
    // progress event + terminal event
    expect(db.find("INSERT INTO publish_job_events")).toHaveLength(2);
  });

  it("does not close the post while a platform is still pending", async () => {
    const db = await record(true, { counts: { total: 3, published: 1, failed: 1 } });
    expect(db.find("UPDATE posts")).toHaveLength(0);
    expect(db.find("INSERT INTO publish_job_events")).toHaveLength(1);
  });

  it("never touches the publication row on success", async () => {
    const db = await record(true, { counts: { total: 1, published: 1, failed: 0 } });
    expect(db.find("UPDATE post_publications")).toHaveLength(0);
  });
});
