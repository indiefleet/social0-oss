import { randomInt } from "node:crypto";
import DodoPayments from "dodopayments";
import { and, desc, eq, gt, inArray, isNull, or, sql } from "drizzle-orm";
import { db } from "../db/index.js";
import { winbackCodes } from "../db/schema.js";
import { env } from "./env.js";
import { PLAN_IDS, SELLABLE_PLAN_TIERS } from "@social0/shared";

/** 20% off, in Dodo basis points (100 bp = 1%). */
export const WINBACK_DISCOUNT_BASIS_POINTS = 2000;
export const WINBACK_VALID_DAYS = 30;
/** No 0/O, 1/I/L: a code read off an email and typed by hand must not be ambiguous. */
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const CODE_RANDOM_LENGTH = 6;
const DAY_MS = 24 * 60 * 60 * 1000;

export type WinbackCodeRow = {
  userId: string;
  code: string;
  dodoDiscountId: string;
  createdAt: Date;
  expiresAt: Date;
  usedAt: Date | null;
};

export type DodoDiscountParams = {
  type: "percentage";
  amount: number;
  code: string;
  usage_limit: number;
  subscription_cycles: number;
  expires_at: string;
  restricted_to: string[];
  name: string;
};

export function generateWinbackCode(): string {
  let suffix = "";
  for (let i = 0; i < CODE_RANDOM_LENGTH; i += 1) {
    suffix += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  }
  return `BACK-${suffix}`;
}

/** The Social0 subscription products (monthly and yearly) the code may be used on. */
export function winbackProductIds(): string[] {
  const ids = new Set<string>();
  for (const tier of SELLABLE_PLAN_TIERS) {
    for (const id of [PLAN_IDS.monthly[tier], PLAN_IDS.yearly[tier]]) {
      if (id) ids.add(id);
    }
  }
  return [...ids];
}

export function buildWinbackDiscountParams(
  code: string,
  expiresAt: Date,
  productIds: string[],
): DodoDiscountParams {
  return {
    type: "percentage",
    amount: WINBACK_DISCOUNT_BASIS_POINTS,
    code,
    usage_limit: 1,
    subscription_cycles: 1,
    expires_at: expiresAt.toISOString(),
    restricted_to: productIds,
    name: "Social0 win-back",
  };
}

/** Unused and not past its expiry. */
export function isWinbackCodeActive(row: WinbackCodeRow, now: Date): boolean {
  return row.usedAt === null && row.expiresAt.getTime() > now.getTime();
}

export type WinbackDeps = {
  now: () => Date;
  productIds: () => string[];
  /** Serializes concurrent creates for one user. */
  withUserLock: <T>(userId: string, fn: () => Promise<T>) => Promise<T>;
  findLatest: (userId: string) => Promise<WinbackCodeRow | null>;
  createDodoDiscount: (
    params: DodoDiscountParams,
  ) => Promise<{ discount_id: string; code: string }>;
  insert: (row: WinbackCodeRow) => Promise<void>;
};

function dodoClient() {
  return new DodoPayments({
    bearerToken: env.DODO_PAYMENTS_API_KEY ?? "",
    environment: env.DODO_PAYMENTS_ENVIRONMENT ?? "test_mode",
  });
}

const defaultDeps: WinbackDeps = {
  now: () => new Date(),
  productIds: winbackProductIds,
  withUserLock: (userId, fn) =>
    db.transaction(async (tx) => {
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtext(${`winback:${userId}`}))`,
      );
      return fn();
    }),
  findLatest: async (userId) => {
    const row = await db.query.winbackCodes.findFirst({
      where: eq(winbackCodes.userId, userId),
      orderBy: desc(winbackCodes.createdAt),
    });
    return row ?? null;
  },
  createDodoDiscount: (params) => dodoClient().discounts.create(params),
  insert: async (row) => {
    await db.insert(winbackCodes).values(row);
  },
};

export class WinbackError extends Error {}

/**
 * The user's win-back code: their existing unused, unexpired one, else a new
 * single-use Dodo discount. A user never holds two active codes. A code that
 * was used or expired is not re-issued here; a fresh one is created only once
 * the previous one is no longer active.
 */
export async function createWinbackCode(
  userId: string,
  deps: WinbackDeps = defaultDeps,
): Promise<{ code: string; expiresAt: Date; reused: boolean }> {
  return deps.withUserLock(userId, async () => {
    const now = deps.now();
    const latest = await deps.findLatest(userId);
    if (latest && isWinbackCodeActive(latest, now)) {
      return { code: latest.code, expiresAt: latest.expiresAt, reused: true };
    }

    const productIds = deps.productIds();
    if (productIds.length === 0) {
      throw new WinbackError("No Social0 product ids are configured.");
    }
    const expiresAt = new Date(now.getTime() + WINBACK_VALID_DAYS * DAY_MS);
    const code = generateWinbackCode();
    const discount = await deps.createDodoDiscount(
      buildWinbackDiscountParams(code, expiresAt, productIds),
    );
    await deps.insert({
      userId,
      code: discount.code || code,
      dodoDiscountId: discount.discount_id,
      createdAt: now,
      expiresAt,
      usedAt: null,
    });
    return { code: discount.code || code, expiresAt, reused: false };
  });
}

/** The user's code if it is still usable (checkout prefill must never leak someone else's). */
export async function findActiveWinbackCode(
  userId: string,
  code: string,
): Promise<string | null> {
  const row = await db.query.winbackCodes.findFirst({
    where: and(
      eq(winbackCodes.userId, userId),
      eq(winbackCodes.code, code.trim().toUpperCase()),
      isNull(winbackCodes.usedAt),
      gt(winbackCodes.expiresAt, new Date()),
    ),
    columns: { code: true },
  });
  return row?.code ?? null;
}

type PaymentDiscountData = {
  status?: string;
  discount_id?: string | null;
  discount_ids?: string[] | null;
  discounts?: Array<{ discount_id?: string; code?: string }> | null;
};

/**
 * payment.succeeded carrying a win-back discount: stamp used_at. Idempotent
 * (only unused rows are touched) so a redelivered webhook is harmless.
 */
export async function markWinbackCodeUsedFromPayment(
  data: PaymentDiscountData,
): Promise<number> {
  if (data.status && data.status !== "succeeded") return 0;
  const ids = new Set<string>();
  const codes = new Set<string>();
  if (data.discount_id) ids.add(data.discount_id);
  for (const id of data.discount_ids ?? []) ids.add(id);
  for (const d of data.discounts ?? []) {
    if (d.discount_id) ids.add(d.discount_id);
    if (d.code) codes.add(d.code.toUpperCase());
  }
  const matches = [
    ids.size ? inArray(winbackCodes.dodoDiscountId, [...ids]) : undefined,
    codes.size ? inArray(winbackCodes.code, [...codes]) : undefined,
  ].filter((m) => m !== undefined);
  if (matches.length === 0) return 0;
  const updated = await db
    .update(winbackCodes)
    .set({ usedAt: new Date() })
    .where(and(isNull(winbackCodes.usedAt), or(...matches)))
    .returning({ id: winbackCodes.id });
  return updated.length;
}
