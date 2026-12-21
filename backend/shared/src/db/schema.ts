import {
  pgTable,
  text,
  uuid,
  timestamp,
  boolean,
  integer,
  bigint,
  real,
  jsonb,
  pgEnum,
  index,
  uniqueIndex,
  unique,
  check,
} from "drizzle-orm/pg-core";
import { relations, sql } from "drizzle-orm";

// ===== ENUMS =====

export const platformEnum = pgEnum("platform", [
  "linkedin",
  "instagram",
  "youtube",
  "pinterest",
  "tiktok",
  "twitter_x",
  "threads",
  "bluesky",
  "facebook",
  "mastodon",
  "google_business",
]);

export const postStatusEnum = pgEnum("post_status", [
  "draft",
  "scheduled",
  "publishing",
  "published",
  "partial",
  "failed",
]);

export const publicationStatusEnum = pgEnum("publication_status", [
  "pending",
  "publishing",
  "published",
  "failed",
]);

export const workspaceRoleEnum = pgEnum("workspace_role", [
  "admin",
  "member",
  "community",
  "analyst",
]);

// ===== BETTER AUTH TABLES =====
// Better Auth creates and owns these tables.
// We reference them here for foreign key relationships and to pass to Better Auth adapter.
export const user = pgTable("user", {
  id: text("id").primaryKey(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified"),
  name: text("name"),
  image: text("image"),
  createdAt: timestamp("created_at"),
  updatedAt: timestamp("updated_at"),
  /**
   * The affiliate (user id) whose ?ref link this account signed up through.
   * Set once, at creation (lib/referrals.ts); FK ON DELETE SET NULL in 0055.
   */
  referredBy: text("referred_by"),
});

// Session table (Better Auth)
export const session = pgTable("session", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .references(() => user.id, { onDelete: "cascade" })
    .notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  token: text("token").notNull().unique(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  createdAt: timestamp("created_at"),
  updatedAt: timestamp("updated_at"),
});

// Account table (Better Auth - for OAuth providers)
export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .references(() => user.id, { onDelete: "cascade" })
      .notNull(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at"),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at"),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at"),
    updatedAt: timestamp("updated_at"),
  },
  (table) => ({
    uniqueProviderAccount: unique().on(table.providerId, table.accountId),
  }),
);

// Verification table (Better Auth - for email verification, password reset, etc.)
export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at"),
  updatedAt: timestamp("updated_at"),
});

// Legal consent audit trail (append-only - new row per acceptance / version)
export const legalAcceptances = pgTable("legal_acceptances", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: text("user_id")
    .references(() => user.id, { onDelete: "cascade" })
    .notNull(),
  documentType: text("document_type").notNull(),
  version: text("version").notNull(),
  acceptedAt: timestamp("accepted_at").defaultNow().notNull(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
});

// ===== X APP CREDENTIALS (bring your own X key, Agency) =====
/** Status of a user's own X app. Anything but `active` stops every X call through it. */
export const X_APP_CREDENTIAL_STATUSES = ["active", "invalid", "no_credits", "revoked"] as const;
export type XAppCredentialStatus = (typeof X_APP_CREDENTIAL_STATUSES)[number];

/**
 * A user's own X developer app (OAuth 2.0 confidential client). Client id and
 * secret are `encryptToken`-ed with the row id as AAD and never leave the
 * server; only `key_last4` (of the client id) is shown. X accounts connected
 * through it point here via `connected_accounts.x_app_credential_id`.
 * Migration 0062.
 */
export const xAppCredentials = pgTable(
  "x_app_credentials",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id")
      .references(() => user.id, { onDelete: "cascade" })
      .notNull(),
    label: text("label").notNull(),
    authMode: text("auth_mode").$type<"oauth2">().default("oauth2").notNull(),
    encryptedClientId: text("encrypted_client_id").notNull(),
    encryptedClientSecret: text("encrypted_client_secret").notNull(),
    keyLast4: text("key_last4").notNull(),
    status: text("status").$type<XAppCredentialStatus>().default("active").notNull(),
    lastVerifiedAt: timestamp("last_verified_at"),
    lastError: text("last_error"),
    /** The non-active status the owner was last emailed about (once per change). */
    statusNotified: text("status_notified"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => ({
    /** One X app per user. */
    userUnique: uniqueIndex("x_app_credentials_user_id_uidx").on(table.userId),
  }),
);

// ===== CONNECTED ACCOUNTS =====
export const connectedAccounts = pgTable("connected_accounts", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: text("user_id")
    .references(() => user.id)
    .notNull(),
  /** Null = personal/Main pool; set when connection belongs to a workspace. */
  workspaceId: uuid("workspace_id").references(() => workspaces.id, {
    onDelete: "set null",
  }),
  platform: platformEnum("platform").notNull(),
  platformUserId: text("platform_user_id").notNull(),
  platformUsername: text("platform_username"),
  profileImageUrl: text("profile_image_url"),
  scopes: text("scopes"), // OAuth scopes granted
  isActive: boolean("is_active").default(true),
  lastSyncedAt: timestamp("last_synced_at"),
  tokenStatus: text("token_status").default("active"), // active | expired | unknown
  encryptedAccessToken: text("encrypted_access_token").notNull(),
  encryptedRefreshToken: text("encrypted_refresh_token"),
  tokenExpiresAt: timestamp("token_expires_at"),
  platformMetadata: jsonb("platform_metadata").$type<Record<string, unknown>>(),
  isTwitterPremium: boolean("is_twitter_premium").default(false),
  platformAccountType: text("platform_account_type").default("personal"), // 'personal' | 'company' (e.g. LinkedIn company pages)
  /**
   * X only. Null = Social0's own X app (OAuth 1.0a: access token + secret in
   * the two token columns). Set = the owner's own X app (OAuth 2.0: access +
   * refresh token, `tokenExpiresAt` = access token expiry). Never fall back
   * from one to the other: see `resolveXAuth`. Migration 0062.
   */
  // No action (checked at statement end): deleting the app with accounts on it
  // still fails, but a user delete cascading to both tables does not.
  xAppCredentialId: uuid("x_app_credential_id").references(() => xAppCredentials.id),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});
/** Uniqueness enforced via partial indexes in migration 0040. */

// ===== MEDIA UPLOADS =====
export const mediaUploads = pgTable("media_uploads", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: text("user_id")
    .references(() => user.id)
    .notNull(),
  filename: text("filename").notNull(),
  originalFilename: text("original_filename").notNull(),
  mimeType: text("mime_type").notNull(), // e.g. image/jpeg, video/mp4
  sizeBytes: integer("size_bytes").notNull(),
  fileHash: text("file_hash"), // SHA-256 for deduplication
  url: text("url"), // S3/origin URL
  processedUrl: text("processed_url"), // Compressed/optimized version
  thumbnailUrl: text("thumbnail_url"), // For videos
  cdnUrl: text("cdn_url"), // CloudFront/R2 CDN URL
  status: text("status").notNull().default("uploaded"), // uploaded | compressing | transcoding | ready | failed
  expiresAt: timestamp("expires_at"), // Delete after N days if unused
  isAttachedToPost: boolean("is_attached_to_post").default(false),
  lastAccessedAt: timestamp("last_accessed_at"),
  uploadIp: text("upload_ip"), // Optional: for abuse detection
  userAgent: text("user_agent"), // Optional: for abuse detection
  createdAt: timestamp("created_at").defaultNow(),
});

// ===== POSTS =====
export const posts = pgTable(
  "posts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id")
      .references(() => user.id)
      .notNull(),
    /** Actor who created the post (may differ from resource owner in Teams). */
    createdByUserId: text("created_by_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    /**
     * Null = Main (personal) pool. Set when created from a workspace context.
     * Existing rows stay null so they remain Main-only.
     */
    workspaceId: uuid("workspace_id").references(() => workspaces.id, {
      onDelete: "set null",
    }),
    originalContent: text("original_content").notNull(), // User's raw input
    finalContent: text("final_content").notNull(), // What gets posted (can be AI-edited)
    isAiEnhanced: boolean("is_ai_enhanced").default(false),
    aiPrompt: text("ai_prompt"),
    mediaIds: uuid("media_ids").array().default([]), // References media_uploads.id
    status: postStatusEnum("status").default("draft"),
    scheduledAt: timestamp("scheduled_at"),
    failureReason: text("failure_reason"), // When status is failed: e.g. payment required, Twitter limit
    metadata: jsonb("metadata").$type<Record<string, unknown>>(), // Platform-specific settings (e.g. TikTok privacy, toggles)
    createdAt: timestamp("created_at").defaultNow(),
    updatedAt: timestamp("updated_at").defaultNow(),
  },
  (table) => ({
    // CHECK constraint: at least one of finalContent (non-empty) or mediaIds (non-empty)
    // This ensures posts have either text content or media (or both)
    contentOrMediaCheck: check(
      "content_or_media_check",
      sql`(trim(final_content) != '' OR array_length(media_ids, 1) > 0)`,
    ),
    /** The scheduled-publish scan (every 5 minutes, cloudflare/cron-worker/src/index.ts). */
    statusScheduledAtIdx: index("posts_status_scheduled_at_idx")
      .on(table.status, table.scheduledAt)
      .where(sql`status IN ('scheduled', 'publishing')`),
  }),
);

// ===== POST PUBLICATIONS =====
export const postPublications = pgTable(
  "post_publications",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    postId: uuid("post_id")
      .references(() => posts.id)
      .notNull(),
    connectedAccountId: uuid("connected_account_id").references(
      () => connectedAccounts.id,
      { onDelete: "set null" },
    ),
    status: publicationStatusEnum("status").default("pending"),
    publishedAt: timestamp("published_at"),
    platformPostId: text("platform_post_id"), // e.g. LinkedIn post ID
    platformPostUrl: text("platform_post_url"), // Link to post on platform
    retryCount: integer("retry_count").default(0),
    maxRetries: integer("max_retries").default(3),
    nextRetryAt: timestamp("next_retry_at"),
    lastError: text("last_error"),
    errorHistory:
      jsonb("error_history").$type<
        Array<{ timestamp: string; error: string; retryCount: number }>
      >(),
    createdAt: timestamp("created_at").defaultNow(),
    updatedAt: timestamp("updated_at").defaultNow(),
  },
  (table) => ({
    uniquePublication: unique().on(table.postId, table.connectedAccountId),
    /** One platform post id per account (concurrent TikTok backfills). */
    accountPlatformPostUnique: uniqueIndex(
      "post_publications_account_platform_post_unique",
    )
      .on(table.connectedAccountId, table.platformPostId)
      .where(sql`platform_post_id IS NOT NULL`),
    connectedAccountPublishedIdx: index(
      "post_publications_connected_account_published_idx",
    ).on(table.connectedAccountId, table.publishedAt.desc()),
  }),
);

// ===== QUEUE SLOTS (recurring weekly schedule) =====
export const queueSlots = pgTable(
  "queue_slots",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id")
      .references(() => user.id, { onDelete: "cascade" })
      .notNull(),
    daysOfWeek: integer("days_of_week").array().notNull(), // 0=Sun, 1=Mon ... 6=Sat; e.g. [1,2,3,4,5] = Mon–Fri
    hour: integer("hour").notNull(), // 0-23, in user's local timezone
    minute: integer("minute").notNull(), // 0-59
    isActive: boolean("is_active").default(true).notNull(),
    createdAt: timestamp("created_at").defaultNow(),
  },
  (table) => ({
    userHourMinuteUnique: unique().on(table.userId, table.hour, table.minute),
  }),
);

// ===== QUEUED POSTS (posts waiting in queue) =====
export const queuedPosts = pgTable("queued_posts", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: text("user_id")
    .references(() => user.id, { onDelete: "cascade" })
    .notNull(),
  postId: uuid("post_id")
    .references(() => posts.id, { onDelete: "cascade" })
    .notNull(),
  slotId: uuid("slot_id").references(() => queueSlots.id, {
    onDelete: "set null",
  }),
  scheduledFor: timestamp("scheduled_for").notNull(),
  status: text("status").default("pending").notNull(), // pending | processing | done | failed
  createdAt: timestamp("created_at").defaultNow(),
});

// ===== PUBLISH JOB TRACKING (SSE + history) =====
export const publishJobStatusEnum = pgEnum("publish_job_status", [
  "queued",
  "processing",
  "completed",
  "failed",
]);

export const publishJobs = pgTable("publish_jobs", {
  trackingId: text("tracking_id").primaryKey(),
  postId: uuid("post_id")
    .references(() => posts.id, { onDelete: "cascade" })
    .notNull(),
  userId: text("user_id")
    .references(() => user.id, { onDelete: "cascade" })
    .notNull(),
  status: publishJobStatusEnum("status").default("queued").notNull(),
  total: integer("total").default(0).notNull(),
  completed: integer("completed").default(0).notNull(),
  failed: integer("failed").default(0).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const publishJobEvents = pgTable("publish_job_events", {
  id: uuid("id").defaultRandom().primaryKey(),
  trackingId: text("tracking_id")
    .references(() => publishJobs.trackingId, { onDelete: "cascade" })
    .notNull(),
  postId: uuid("post_id").notNull(),
  userId: text("user_id").notNull(),
  phase: text("phase").notNull(),
  platform: platformEnum("platform"),
  connectedAccountId: uuid("connected_account_id"),
  message: text("message"),
  progress: jsonb("progress").$type<{
    completed: number;
    failed: number;
    total: number;
  }>(),
  createdAt: timestamp("created_at").defaultNow(),
});

// ===== PUBLISH RELIABILITY =====
export const publishAttempts = pgTable("publish_attempts", {
  id: uuid("id").defaultRandom().primaryKey(),
  publicationId: uuid("publication_id")
    .references(() => postPublications.id, { onDelete: "cascade" })
    .notNull(),
  postId: uuid("post_id")
    .references(() => posts.id, { onDelete: "cascade" })
    .notNull(),
  userId: text("user_id")
    .references(() => user.id, { onDelete: "cascade" })
    .notNull(),
  platform: platformEnum("platform").notNull(),
  connectedAccountId: uuid("connected_account_id").notNull(),
  jobId: text("job_id"),
  attempt: integer("attempt").default(1).notNull(),
  status: text("status").notNull(), // started | succeeded | failed
  platformPostId: text("platform_post_id"),
  error: text("error"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const publishFailures = pgTable("publish_failures", {
  id: uuid("id").defaultRandom().primaryKey(),
  publicationId: uuid("publication_id")
    .references(() => postPublications.id, { onDelete: "cascade" })
    .notNull(),
  postId: uuid("post_id")
    .references(() => posts.id, { onDelete: "cascade" })
    .notNull(),
  userId: text("user_id")
    .references(() => user.id, { onDelete: "cascade" })
    .notNull(),
  platform: platformEnum("platform").notNull(),
  connectedAccountId: uuid("connected_account_id").notNull(),
  error: text("error").notNull(),
  jobId: text("job_id"),
  attempts: integer("attempts").default(1).notNull(),
  resolvedAt: timestamp("resolved_at"),
  createdAt: timestamp("created_at").defaultNow(),
});

// ===== SECURITY & API PLATFORM =====
export const securityEvents = pgTable("security_events", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
  eventType: text("event_type").notNull(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  metadata: jsonb("metadata").$type<Record<string, unknown>>(),
  createdAt: timestamp("created_at").defaultNow(),
});

export const apiKeys = pgTable("api_keys", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: text("user_id")
    .references(() => user.id, { onDelete: "cascade" })
    .notNull(),
  name: text("name").notNull(),
  keyHash: text("key_hash").notNull(),
  keyPrefix: text("key_prefix").notNull(),
  lastUsedAt: timestamp("last_used_at"),
  expiresAt: timestamp("expires_at"),
  revokedAt: timestamp("revoked_at"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const userWebhookSubscriptions = pgTable("user_webhook_subscriptions", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: text("user_id")
    .references(() => user.id, { onDelete: "cascade" })
    .notNull(),
  url: text("url").notNull(),
  secret: text("secret").notNull(),
  events: text("events").array().notNull(),
  active: boolean("active").default(true).notNull(),
  // Denormalized summary of the newest attempt so listing a subscription answers
  // "is my endpoint receiving anything?" without joining the delivery log.
  lastDeliveryAt: timestamp("last_delivery_at"),
  lastDeliveryStatus: text("last_delivery_status"), // delivered | failed | blocked
  lastDeliveryResponseStatus: integer("last_delivery_response_status"),
  lastDeliveryError: text("last_delivery_error"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

/**
 * One row per delivered event per subscription — every retry of the same event
 * collapses into a single row. Trimmed to the newest rows per subscription on
 * write (see WEBHOOK_DELIVERY_LOG_LIMIT), so this table stays small.
 */
export const webhookDeliveries = pgTable(
  "webhook_deliveries",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    subscriptionId: uuid("subscription_id")
      .references(() => userWebhookSubscriptions.id, { onDelete: "cascade" })
      .notNull(),
    userId: text("user_id")
      .references(() => user.id, { onDelete: "cascade" })
      .notNull(),
    /** Payload `id`, echoed to the endpoint as X-Social0-Delivery-Id. */
    deliveryId: uuid("delivery_id").notNull(),
    event: text("event").notNull(),
    url: text("url").notNull(),
    status: text("status").notNull(), // delivered | failed | blocked
    responseStatus: integer("response_status"),
    attempts: integer("attempts").default(0).notNull(),
    durationMs: integer("duration_ms"),
    error: text("error"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => ({
    subscriptionCreatedIdx: index(
      "webhook_deliveries_subscription_created_idx",
    ).on(table.subscriptionId, table.createdAt),
  }),
);

// ===== USER SETTINGS =====
export const userSettings = pgTable(
  "user_settings",
  {
    userId: text("user_id")
      .references(() => user.id)
      .primaryKey(),
    timezone: text("timezone").default("UTC"),
    defaultPlatforms: platformEnum("default_platforms").array(),
    emailNotifications: boolean("email_notifications").default(true),
    automationEmails: boolean("automation_emails").default(true),
    emailOnPostFailed: boolean("email_on_post_failed").default(true),
    useFilenameAsCaption: boolean("use_filename_as_caption").default(false),
    use24HourTimeFormat: boolean("use_24_hour_time_format").default(false),
    dateFormat: text("date_format").default("dd/MM/yyyy"), // dd/MM/yyyy | MM/dd/yyyy | yyyy-MM-dd
    weeklyPostingGoal: integer("weekly_posting_goal").default(3),
    subscriptionTier: text("subscription_tier").default("free"), // free | creator | agency | legacy: starter | growth | pro | max
    subscriptionExpiresAt: timestamp("subscription_expires_at"),
    subscriptionId: text("subscription_id"), // Payment provider subscription ID (portal/cancel)
    /**
     * When subscription_tier or subscription_id last changed. Set by the
     * user_settings_subscription_updated_at trigger (0049), never by app code.
     */
    subscriptionUpdatedAt: timestamp("subscription_updated_at", {
      withTimezone: true,
    }),
    customerId: text("customer_id"), // Payment provider customer ID
    hasUsedTrial: boolean("has_used_trial").default(false), // true once user has ever had a paid plan (trial or paid); used for messaging when limit is 0
    onboardingCompleted: boolean("onboarding_completed").default(false),
    onboardingGoal: text("onboarding_goal"),
    /** Scheduled downgrade: target tier at period end (starter | growth). Cleared when cancelled or after switch. */
    pendingPlanTier: text("pending_plan_tier"),
    /** Downgrade feedback (captured before scheduling downgrade). */
    downgradeReason: text("downgrade_reason"),
    /** True when user cancelled; access until subscription_expires_at. Cleared when sub ends or user undoes cancel. */
    subscriptionCancelAtPeriodEnd: boolean(
      "subscription_cancel_at_period_end",
    ).default(false),
    /** Lifetime posts used on the free tier (no reset). */
    freePostsUsed: integer("free_posts_used").default(0).notNull(),
    /**
     * Agency accounts paid above the 59 included (quantity of the Dodo
     * extra-account add-on). Synced from the Dodo webhook; 0 on other plans.
     */
    extraAccounts: integer("extra_accounts").default(0).notNull(),
    /** "How did you hear about us?" answer from onboarding step 1 (0051). */
    signupSource: text("signup_source"),
    /** First-visit UTM tags, referrer and landing page; written once (0051). */
    signupAttribution: jsonb("signup_attribution").$type<Record<string, string>>(),
    /** Founder lifecycle emails already sent: { welcome?: ISO, noAccount?: ISO, noPost?: ISO } (0051). */
    lifecycleEmails: jsonb("lifecycle_emails")
      .$type<Record<string, string>>()
      .default({})
      .notNull(),
    /** Dodo on_hold: a renewal charge failed. Cleared once paid or the subscription ends (0053). */
    paymentFailedAt: timestamp("payment_failed_at", { withTimezone: true }),
    /** When the user asked to cancel, and when the paid plan ended (0053). */
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    planEndedAt: timestamp("plan_ended_at", { withTimezone: true }),
    /** White-label name and logo URL on client approval pages and reports (0054). */
    agencyBrandName: text("agency_brand_name"),
    agencyBrandLogoUrl: text("agency_brand_logo_url"),
    /** Active Teams workspace for collaboration context (nullable). */
    activeWorkspaceId: uuid("active_workspace_id"),
  },
  (table) => ({
    /** One subscription belongs to one user. */
    subscriptionIdUnique: uniqueIndex("user_settings_subscription_id_unique")
      .on(table.subscriptionId)
      .where(sql`subscription_id IS NOT NULL`),
  }),
);

// ===== TEAMS / WORKSPACES =====
/** Collaboration org. Owner is the Pro billing subscriber. Max 5 per owner. */
export const teams = pgTable("teams", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  ownerUserId: text("owner_user_id")
    .references(() => user.id, { onDelete: "cascade" })
    .notNull(),
  /**
   * True = real team (listed on /teams, inviteable, counts toward team cap).
   * False = solo workspace container (workspaces board / switcher only).
   */
  isCollaborative: boolean("is_collaborative").default(true).notNull(),
  /** Workspace opened when entering this team (joined-team URL mode). */
  defaultWorkspaceId: uuid("default_workspace_id"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const teamMembers = pgTable(
  "team_members",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    teamId: uuid("team_id")
      .references(() => teams.id, { onDelete: "cascade" })
      .notNull(),
    userId: text("user_id")
      .references(() => user.id, { onDelete: "cascade" })
      .notNull(),
    role: workspaceRoleEnum("role").default("member").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => ({
    teamUserUnique: unique().on(table.teamId, table.userId),
  }),
);

export const teamInvitations = pgTable("team_invitations", {
  id: uuid("id").defaultRandom().primaryKey(),
  teamId: uuid("team_id")
    .references(() => teams.id, { onDelete: "cascade" })
    .notNull(),
  email: text("email").notNull(),
  role: workspaceRoleEnum("role").default("member").notNull(),
  token: text("token").notNull().unique(),
  invitedByUserId: text("invited_by_user_id").references(() => user.id, {
    onDelete: "set null",
  }),
  expiresAt: timestamp("expires_at").notNull(),
  acceptedAt: timestamp("accepted_at"),
  revokedAt: timestamp("revoked_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

/** Workspace under a team. Connections/posts scope here; access via team membership. */
export const workspaces = pgTable("workspaces", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  /** Phosphor icon key for switcher / board (e.g. briefcase, house). */
  icon: text("icon").notNull().default("briefcase"),
  teamId: uuid("team_id")
    .references(() => teams.id, { onDelete: "cascade" })
    .notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

// Legacy aliases kept only until migration 0041 is applied everywhere —
// removed: workspaceMembers, workspaceInvitations (use team_* instead).

// ===== TRIAL CLAIMS (one trial per normalized billing email, forever) =====
export const trialClaims = pgTable("trial_claims", {
  normalizedEmail: text("normalized_email").primaryKey(),
  userId: text("user_id")
    .references(() => user.id, { onDelete: "cascade" })
    .notNull(),
  customerId: text("customer_id"),
  claimedAt: timestamp("claimed_at").defaultNow().notNull(),
});

// ===== SUBSCRIPTION CANCELLATION FEEDBACK =====
export const subscriptionCancellations = pgTable("subscription_cancellations", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: text("user_id")
    .references(() => user.id, { onDelete: "cascade" })
    .notNull(),
  subscriptionId: text("subscription_id").notNull(),
  reason: text("reason").notNull(),
  /** Save offer shown before cancelling (e.g. "downgrade_creator"); null = none shown (0054). */
  saveOffer: text("save_offer"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// ===== CLIENT APPROVALS + REPORT LINKS (Agency) =====
/** One row per approval link sent for a post; the newest row is the current state. */
export const postApprovals = pgTable(
  "post_approvals",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    postId: uuid("post_id")
      .references(() => posts.id, { onDelete: "cascade" })
      .notNull(),
    /** Workspace owner (the Agency subscriber). */
    userId: text("user_id")
      .references(() => user.id, { onDelete: "cascade" })
      .notNull(),
    createdByUserId: text("created_by_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    token: text("token").notNull().unique(),
    /** pending | approved | changes_requested */
    status: text("status").default("pending").notNull(),
    reviewerName: text("reviewer_name"),
    comment: text("comment"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    decidedAt: timestamp("decided_at"),
  },
  (table) => ({
    postIdx: index("post_approvals_post_idx").on(table.postId, table.createdAt),
  }),
);

/** Share link for the white-label monthly client report of one workspace (null = Main). */
export const clientReportLinks = pgTable("client_report_links", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: text("user_id")
    .references(() => user.id, { onDelete: "cascade" })
    .notNull(),
  workspaceId: uuid("workspace_id").references(() => workspaces.id, {
    onDelete: "cascade",
  }),
  token: text("token").notNull().unique(),
  revokedAt: timestamp("revoked_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

/** Read-only share link for one workspace's calendar (null = Main) (0056). */
export const calendarShareLinks = pgTable("calendar_share_links", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: text("user_id")
    .references(() => user.id, { onDelete: "cascade" })
    .notNull(),
  workspaceId: uuid("workspace_id").references(() => workspaces.id, {
    onDelete: "cascade",
  }),
  createdByUserId: text("created_by_user_id").references(() => user.id, {
    onDelete: "set null",
  }),
  token: text("token").notNull().unique(),
  includeDrafts: boolean("include_drafts").default(false).notNull(),
  expiresAt: timestamp("expires_at"),
  revokedAt: timestamp("revoked_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// ===== RESURFACE (X / Twitter) =====
export const resurfaceSchedules = pgTable("resurface_schedules", {
  id: uuid("id").defaultRandom().primaryKey(),
  postId: uuid("post_id")
    .references(() => posts.id, { onDelete: "cascade" })
    .notNull(),
  platform: text("platform").notNull(), // "x" for now
  intervalHours: real("interval_hours").notNull(),
  maxResurfaces: integer("max_resurfaces").notNull(),
  plugComment: text("plug_comment"),
  isActive: boolean("is_active").default(true).notNull(),
  resurfacesDone: integer("resurfaces_done").default(0).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const resurfaceEvents = pgTable("resurface_events", {
  id: uuid("id").defaultRandom().primaryKey(),
  scheduleId: uuid("schedule_id")
    .references(() => resurfaceSchedules.id, { onDelete: "cascade" })
    .notNull(),
  platformReshareId: text("platform_reshare_id"),
  plugCommentId: text("plug_comment_id"),
  executedAt: timestamp("executed_at"),
  nextExecuteAt: timestamp("next_execute_at"),
  status: text("status").notNull(), // "pending" | "done" | "failed"
  createdAt: timestamp("created_at").defaultNow(),
});

// ===== CAPTION SNIPPETS (saved captions / hashtag sets, 0052) =====
/**
 * Reusable text the composer inserts: hashtag sets, signatures, CTAs.
 * Scoped like posts: the resource owner plus the workspace (null = Main),
 * so teammates in a workspace share one library.
 */
export const captionSnippets = pgTable(
  "caption_snippets",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id")
      .references(() => user.id, { onDelete: "cascade" })
      .notNull(),
    workspaceId: uuid("workspace_id").references(() => workspaces.id, {
      onDelete: "cascade",
    }),
    createdByUserId: text("created_by_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    name: text("name").notNull(),
    body: text("body").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => ({
    userWorkspaceIdx: index("caption_snippets_user_workspace_idx").on(
      table.userId,
      table.workspaceId,
    ),
  }),
);

// ===== REFERRALS (affiliate program) =====
/** A user who joined the affiliate program: their ?ref code and click count. */
export const affiliates = pgTable("affiliates", {
  userId: text("user_id")
    .references(() => user.id, { onDelete: "cascade" })
    .primaryKey(),
  code: text("code").notNull().unique(),
  clicks: integer("clicks").default(0).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

/**
 * 30% of one Dodo payment by a referred user. One row per payment.
 * status: pending -> paid (set by hand after the payout) -> reversed on a
 * refund or lost chargeback; a reversed row keeps paid_at so a clawback of
 * an already paid row comes off the next payout.
 */
export const affiliateCommissions = pgTable(
  "affiliate_commissions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    affiliateUserId: text("affiliate_user_id")
      .references(() => user.id, { onDelete: "cascade" })
      .notNull(),
    referredUserId: text("referred_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    paymentId: text("payment_id").notNull().unique(),
    netAmountCents: integer("net_amount_cents").notNull(),
    commissionCents: integer("commission_cents").notNull(),
    currency: text("currency").notNull(),
    status: text("status").default("pending").notNull(),
    /** Soft abuse flag for manual review, e.g. "same_email_domain". */
    flag: text("flag"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    paidAt: timestamp("paid_at"),
    reversedAt: timestamp("reversed_at"),
  },
  (table) => ({
    affiliateIdx: index("affiliate_commissions_affiliate_idx").on(
      table.affiliateUserId,
      table.createdAt,
    ),
  }),
);

// ===== WIN-BACK DISCOUNT CODES =====
/**
 * One single-use Dodo discount per churned user we invite back. Each row maps
 * to its own Dodo discount (usage_limit 1), so a code can never be shared
 * twice. used_at is set by the Dodo payment webhook.
 */
export const winbackCodes = pgTable(
  "winback_codes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id")
      .references(() => user.id, { onDelete: "cascade" })
      .notNull(),
    code: text("code").notNull().unique(),
    dodoDiscountId: text("dodo_discount_id").notNull().unique(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    expiresAt: timestamp("expires_at").notNull(),
    usedAt: timestamp("used_at"),
  },
  (table) => ({
    userIdx: index("winback_codes_user_idx").on(table.userId, table.createdAt),
  }),
);

/**
 * X API dollars spent, in millionths of a dollar. One row per scope:
 * `u:<userId>:<YYYY-MM>` (a user's month), `g:<YYYY-MM-DD>` (everyone's day) and
 * `trip:<YYYY-MM-DD>` (the daily ceiling was hit; 0 = owner not yet told, 1 = told).
 * See lib/x-spend.ts.
 */
export const xSpend = pgTable("x_spend", {
  scope: text("scope").primaryKey(),
  microUsd: bigint("micro_usd", { mode: "number" }).default(0).notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

// ===== AUTO-PLUG (X milestone-based reply) =====
export const autoPlugs = pgTable("auto_plugs", {
  id: uuid("id").defaultRandom().primaryKey(),
  postId: uuid("post_id")
    .references(() => posts.id, { onDelete: "cascade" })
    .notNull(),
  connectedAccountId: uuid("connected_account_id")
    .references(() => connectedAccounts.id, { onDelete: "cascade" })
    .notNull(),
  platform: text("platform").default("x").notNull(),
  metricType: text("metric_type").notNull(), // "likes" | "retweets"
  metricThreshold: integer("metric_threshold").notNull(),
  plugComment: text("plug_comment").notNull(),
  status: text("status").notNull(), // "watching" | "triggered" | "expired" | "failed"
  platformPostId: text("platform_post_id").notNull(),
  plugTweetId: text("plug_tweet_id"),
  expiresAt: timestamp("expires_at").notNull(),
  /** When the cron last took this plug to read X; null = never, so due at once. */
  lastCheckedAt: timestamp("last_checked_at"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// ===== RELATIONS =====

export const userRelations = relations(user, ({ one, many }) => ({
  connectedAccounts: many(connectedAccounts),
  posts: many(posts),
  mediaUploads: many(mediaUploads),
  queueSlots: many(queueSlots),
  queuedPosts: many(queuedPosts),
  settings: one(userSettings, {
    fields: [user.id],
    references: [userSettings.userId],
  }),
}));

export const connectedAccountsRelations = relations(
  connectedAccounts,
  ({ one, many }) => ({
    user: one(user, {
      fields: [connectedAccounts.userId],
      references: [user.id],
    }),
    publications: many(postPublications),
    autoPlugs: many(autoPlugs),
  }),
);

export const resurfaceSchedulesRelations = relations(
  resurfaceSchedules,
  ({ one, many }) => ({
    post: one(posts, {
      fields: [resurfaceSchedules.postId],
      references: [posts.id],
    }),
    events: many(resurfaceEvents),
  }),
);

export const resurfaceEventsRelations = relations(
  resurfaceEvents,
  ({ one }) => ({
    schedule: one(resurfaceSchedules, {
      fields: [resurfaceEvents.scheduleId],
      references: [resurfaceSchedules.id],
    }),
  }),
);

export const autoPlugsRelations = relations(autoPlugs, ({ one }) => ({
  post: one(posts, {
    fields: [autoPlugs.postId],
    references: [posts.id],
  }),
  connectedAccount: one(connectedAccounts, {
    fields: [autoPlugs.connectedAccountId],
    references: [connectedAccounts.id],
  }),
}));

export const postsRelations = relations(posts, ({ one, many }) => ({
  user: one(user, {
    fields: [posts.userId],
    references: [user.id],
  }),
  publications: many(postPublications),
  resurfaceSchedules: many(resurfaceSchedules),
  autoPlugs: many(autoPlugs),
  queuedPost: one(queuedPosts),
}));

export const postPublicationsRelations = relations(
  postPublications,
  ({ one }) => ({
    post: one(posts, {
      fields: [postPublications.postId],
      references: [posts.id],
    }),
    connectedAccount: one(connectedAccounts, {
      fields: [postPublications.connectedAccountId],
      references: [connectedAccounts.id],
    }),
  }),
);

export const mediaUploadsRelations = relations(mediaUploads, ({ one }) => ({
  user: one(user, {
    fields: [mediaUploads.userId],
    references: [user.id],
  }),
}));

export const userSettingsRelations = relations(userSettings, ({ one }) => ({
  user: one(user, {
    fields: [userSettings.userId],
    references: [user.id],
  }),
  activeWorkspace: one(workspaces, {
    fields: [userSettings.activeWorkspaceId],
    references: [workspaces.id],
  }),
}));

export const workspacesRelations = relations(workspaces, ({ one }) => ({
  team: one(teams, {
    fields: [workspaces.teamId],
    references: [teams.id],
  }),
}));

export const teamsRelations = relations(teams, ({ one, many }) => ({
  owner: one(user, {
    fields: [teams.ownerUserId],
    references: [user.id],
  }),
  members: many(teamMembers),
  invitations: many(teamInvitations),
  workspaces: many(workspaces),
}));

export const teamMembersRelations = relations(teamMembers, ({ one }) => ({
  team: one(teams, {
    fields: [teamMembers.teamId],
    references: [teams.id],
  }),
  user: one(user, {
    fields: [teamMembers.userId],
    references: [user.id],
  }),
}));

export const teamInvitationsRelations = relations(
  teamInvitations,
  ({ one }) => ({
    team: one(teams, {
      fields: [teamInvitations.teamId],
      references: [teams.id],
    }),
    invitedBy: one(user, {
      fields: [teamInvitations.invitedByUserId],
      references: [user.id],
    }),
  }),
);

export const queueSlotsRelations = relations(queueSlots, ({ one }) => ({
  user: one(user, {
    fields: [queueSlots.userId],
    references: [user.id],
  }),
}));

export const queuedPostsRelations = relations(queuedPosts, ({ one }) => ({
  user: one(user, {
    fields: [queuedPosts.userId],
    references: [user.id],
  }),
  post: one(posts, {
    fields: [queuedPosts.postId],
    references: [posts.id],
  }),
  slot: one(queueSlots, {
    fields: [queuedPosts.slotId],
    references: [queueSlots.id],
  }),
}));
