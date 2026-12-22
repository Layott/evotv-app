export type UUID = string;
export type ISODate = string;

/**
 * Top-level content pillar. EVO TV spans three editorial verticals; every
 * stream / VOD / clip / channel rolls up under one of these so Discover,
 * Home rails, and user pillar prefs can filter coherently.
 *
 * - `esports` - gaming streams, tournaments, match VODs, clips
 * - `anime` - anime reaction streams, watch-alongs, otaku podcasts, cosplay
 * - `lifestyle` - lifestyle podcasts, talk shows, news, creator-led shows
 */
export type ContentPillar = "esports" | "anime" | "lifestyle";

export const CONTENT_PILLARS: ReadonlyArray<ContentPillar> = [
  "esports",
  "anime",
  "lifestyle",
];

export const PILLAR_LABELS: Record<ContentPillar, string> = {
  esports: "Esports",
  anime: "Anime",
  lifestyle: "Lifestyle",
};

/**
 * Content maturity rating. Ranks low-to-high so a viewer's max-allowed level
 * gates everything at or below it. "kids" doubles as kids-mode (only kids-rated
 * content shows). Optional on content rows so legacy mocks stay typecheck-green.
 */
export type MaturityRating = "kids" | "pg" | "teen" | "mature";
export const MATURITY_ORDER: Record<MaturityRating, number> = { kids: 0, pg: 1, teen: 2, mature: 3 };
export const MATURITY_LABELS: Record<MaturityRating, string> = { kids: "Kids", pg: "PG", teen: "Teen", mature: "Mature" };

/* ── Phase 9b - Shows / Seasons / Episodes ───────────────────────────── */

export type ShowStatus = "airing" | "completed" | "upcoming" | "hiatus";
export type ShowOriginType = "evo_original" | "licensed" | "syndicated";

export interface Show {
  id: UUID;
  slug: string;
  title: string;
  synopsis: string;
  heroUrl: string;
  posterUrl: string;
  pillar: ContentPillar;
  originType: ShowOriginType;
  status: ShowStatus;
  primaryCreatorHandle: string;
  totalSeasons: number;
  totalEpisodes: number;
  /** Average of the viewer reviews, out of 5. Null when there are none. */
  rating: number | null;
  ratingCount: number;
  releasedAt: ISODate;
  /** Optional tags surfaced on show landing chips: "Action", "Talk show", etc. */
  tags: string[];
  /** Content maturity rating. Optional during migration; unrated defaults to teen. */
  maturityRating?: MaturityRating;
  /** Free-form content descriptors ("violence", "language", ...). Optional. */
  contentTags?: string[];
  /** Paid. An episode's own value overrides its show's. */
  isPremium?: boolean;
}

export interface Season {
  id: UUID;
  showId: UUID;
  seasonNumber: number;
  title: string;
  episodeCount: number;
  releasedAt: ISODate;
}

export interface Episode {
  /** Sold on its own (pay per view): the server says so and whether it is still to be bought. */
  paid?: true;
  requiresPurchase?: true;
  id: UUID;
  showId: UUID;
  seasonId: UUID;
  seasonNumber: number;
  episodeNumber: number;
  title: string;
  synopsis: string;
  thumbnailUrl: string;
  runtimeSec: number;
  hlsUrl: string;
  /**
   * Set by the API when it withheld `hlsUrl`: signed out, not on a plan that
   * opens it, or not aired yet. `availableAt` is when an early-access episode
   * opens to everyone.
   */
  requiresAuth?: true;
  requiresPremium?: true;
  comingSoon?: true;
  availableAt?: string;
  /** Skip-intro markers. Both seconds-since-start. Optional. */
  introStartSec?: number;
  introEndSec?: number;
  /** Premiere drop time (used for countdown UI on upcoming episodes). */
  premiereAt: ISODate;
  releasedAt: ISODate;
  /** Paid. An episode's own value overrides its show's. */
  isPremium?: boolean;
}

export interface EpisodeProgress {
  userId: UUID;
  episodeId: UUID;
  positionSec: number;
  completedAt: ISODate | null;
  updatedAt: ISODate;
}

export type WatchlistStatus = "watching" | "completed" | "on_hold" | "dropped" | "plan_to_watch";

export interface ShowWatchlist {
  userId: UUID;
  showId: UUID;
  status: WatchlistStatus;
  addedAt: ISODate;
}

export type Role =
  | "guest"
  | "user"
  | "premium"
  | "creator"
  | "support_admin"
  | "programmer"
  | "broadcast_op"
  | "moderator"
  | "finance_admin"
  | "admin"
  | "head_admin";

export const ADMIN_TIER_ROLES: ReadonlyArray<Role> = [
  "support_admin",
  "programmer",
  "broadcast_op",
  "moderator",
  "finance_admin",
  "admin",
  "head_admin",
];

export interface Profile {
  id: UUID;
  handle: string;
  displayName: string;
  avatarUrl: string;
  bio: string;
  role: Role;
  country: string;
  onboardedAt: ISODate | null;
  createdAt: ISODate;
}

export interface UserPrefs {
  userId: UUID;
  favoriteGames: UUID[];
  favoriteTeams: UUID[];
  favoritePlayers: UUID[];
  notifOptIn: {
    goLive: boolean;
    eventReminder: boolean;
    newVod: boolean;
    weeklyDigest: boolean;
  };
  playback: {
    defaultQuality: "auto" | "1080p" | "720p" | "480p" | "360p";
    captions: boolean;
    autoplay: boolean;
  };
  language: "en" | "fr" | "pt" | "ha" | "yo" | "ig" | "sw";
  theme: "system" | "light" | "dark";
  /**
   * Viewer's MAX allowed maturity level. Content above this rank is hidden
   * across the app. "kids" == kids mode. Defaults to "mature".
   */
  maturityPreference: MaturityRating;
}

export interface Game {
  id: UUID;
  slug: string;
  name: string;
  shortName: string;
  coverUrl: string;
  iconUrl: string;
  category: "br" | "fps" | "moba" | "sports" | "fighting";
  platform: "mobile" | "pc" | "console";
  activePlayers: number;
  enabled: boolean;
  featured: boolean;
  displayOrder: number;
}

export interface Team {
  id: UUID;
  slug: string;
  name: string;
  tag: string;
  logoUrl: string;
  country: string;
  region: string;
  gameId: UUID;
  ranking: number;
  followers: number;
  wins: number;
  losses: number;
}

export interface Player {
  id: UUID;
  handle: string;
  realName: string;
  avatarUrl: string;
  teamId: UUID | null;
  gameId: UUID;
  role: string;
  country: string;
  kda: number;
  followers: number;
}

export type EventStatus = "scheduled" | "live" | "completed" | "cancelled";
export type EventTier = "s" | "a" | "b" | "c";

export interface EsportsEvent {
  id: UUID;
  slug: string;
  title: string;
  gameId: UUID;
  startsAt: ISODate;
  endsAt: ISODate;
  status: EventStatus;
  tier: EventTier;
  bannerUrl: string;
  thumbnailUrl: string;
  description: string;
  prizePoolNgn: number;
  teamIds: UUID[];
  region: string;
  format: string;
  viewerCount?: number;
}

export type MatchState = "scheduled" | "live" | "completed";

export interface Match {
  id: UUID;
  eventId: UUID;
  teamAId: UUID;
  teamBId: UUID;
  scheduledAt: ISODate;
  state: MatchState;
  scoreA: number;
  scoreB: number;
  round: string;
  bestOf: number;
}

export type StreamerType = "official" | "creator";

export interface Stream {
  /** Sold on its own (pay per view): the server says so and whether it is still to be bought. */
  paid?: true;
  requiresPurchase?: true;
  id: UUID;
  title: string;
  description: string;
  eventId: UUID | null;
  gameId: UUID;
  streamerType: StreamerType;
  streamerName: string;
  streamerAvatarUrl: string;
  isLive: boolean;
  startedAt: ISODate | null;
  endedAt: ISODate | null;
  hlsUrl: string;
  /** The 24/7 flagship. It is never recorded, so it has no rewind and no replays. */
  isMainChannel?: boolean;
  /** Where the broadcast comes from; replays exist only for our own RTMP ingest. */
  ingestKind?: "manual" | "cloudflare" | "rtmp";
  /**
   * Set by the API when it withheld `hlsUrl` because the caller is signed out.
   * Lets a client tell "no video source configured yet" apart from "you are not
   * allowed to see this", which need different screens.
   */
  requiresAuth?: true;
  thumbnailUrl: string;
  /**
   * Audience size, admin only.
   *
   * Absent means the caller is not allowed to know, which is different from 0,
   * meaning nobody is watching. The backend strips it from every public
   * response, so the app simply renders nothing when it is not there.
   */
  viewerCount?: number;
  peakViewerCount?: number;
  language: string;
  tags: string[];
  isPremium: boolean;
  /**
   * Top-level pillar. Optional during the Phase 9a migration - defaults to
   * `esports` for rows that pre-date the column. Once the backend backfills
   * every row, this should be required.
   */
  pillar?: ContentPillar;
  /** Pre-announced airtime for EPG. NULL for unscheduled or live-only streams. */
  scheduledStartAt?: ISODate | null;
  /** Pre-announced duration in minutes. Pairs with scheduledStartAt. */
  scheduledDurationMin?: number | null;
  /** Admin-chosen media file the office playout engine should air for this
   *  scheduled program. Only present on admin endpoints. */
  playoutFilePath?: string | null;
  /** Content maturity rating. Optional during migration; unrated defaults to teen. */
  maturityRating?: MaturityRating;
  /** Free-form content descriptors ("violence", "language", ...). Optional. */
  contentTags?: string[];
  /** Only present on admin endpoints. Public list endpoints filter out deleted rows. */
  deletedAt?: ISODate | null;
}

export interface VodChapter {
  label: string;
  startSec: number;
}

export interface Vod {
  /** Sold on its own (pay per view): the server says so and whether it is still to be bought. */
  paid?: true;
  requiresPurchase?: true;
  id: UUID;
  /** The channel (streams row) it belongs to, or null. */
  streamId: UUID | null;
  /** True when this is the replay of a broadcast; false for an uploaded video. */
  isReplay?: boolean;
  /** URL slug; null on old rows, which are addressed by id. */
  slug?: string | null;
  title: string;
  description: string;
  gameId: UUID;
  durationSec: number;
  hlsUrl: string;
  mp4Url: string;
  thumbnailUrl: string;
  publishedAt: ISODate;
  chapters: VodChapter[];
  /**
   * Audience size, admin only.
   *
   * Absent means the caller is not allowed to know, which is different from 0,
   * meaning nobody is watching. The backend strips it from every public
   * response, so the app simply renders nothing when it is not there.
   */
  viewCount?: number;
  likeCount: number;
  isPremium: boolean;
  pillar?: ContentPillar;
  /** Content maturity rating. Optional during migration; unrated defaults to teen. */
  maturityRating?: MaturityRating;
  /** Free-form content descriptors ("violence", "language", ...). Optional. */
  contentTags?: string[];
}

export interface Clip {
  id: UUID;
  vodId: UUID | null;
  streamId: UUID | null;
  title: string;
  creatorHandle: string;
  creatorAvatarUrl: string;
  durationSec: number;
  mp4Url: string;
  /** Set by the API when it withheld `mp4Url`: cut from a video this viewer may not watch. */
  requiresAuth?: true;
  requiresPremium?: true;
  comingSoon?: true;
  thumbnailUrl: string;
  /**
   * Audience size, admin only.
   *
   * Absent means the caller is not allowed to know, which is different from 0,
   * meaning nobody is watching. The backend strips it from every public
   * response, so the app simply renders nothing when it is not there.
   */
  viewCount?: number;
  likeCount: number;
  createdAt: ISODate;
  gameId: UUID;
  pillar?: ContentPillar;
  /** Content maturity rating. Optional during migration; unrated defaults to teen. */
  maturityRating?: MaturityRating;
  /** Free-form content descriptors ("violence", "language", ...). Optional. */
  contentTags?: string[];
}

export interface ChatMessage {
  id: UUID;
  /** Null under a recording. One of the two is always set. */
  streamId: UUID | null;
  vodId?: UUID | null;
  /** The message this one answers, if any. */
  parentId?: UUID | null;
  /**
   * The parent as the server resolved it, so a reply reads on its own.
   *
   * Quoting the id would make the app fetch a message it may never show, and
   * quoting the body the client happens to hold would mean a reply to
   * something scrolled away has nothing to quote.
   */
  parent?: { id: UUID; userHandle: string | null; body: string } | null;
  userId: UUID;
  userHandle: string;
  userAvatarUrl: string;
  userRole: Role;
  /** The paid plan shown beside the name. Absent for free viewers. */
  memberPlan?: SubscriptionTier;
  body: string;
  createdAt: ISODate;
  isDeleted: boolean;
  isPinned: boolean;
}

export interface PollOption {
  id: string;
  label: string;
  votes: number;
}

export interface Poll {
  id: UUID;
  streamId: UUID;
  question: string;
  options: PollOption[];
  createdAt: ISODate;
  closesAt: ISODate;
  isClosed: boolean;
  totalVotes: number;
}

export type FollowTarget = "team" | "player" | "streamer";

export interface Follow {
  userId: UUID;
  targetType: FollowTarget;
  targetId: UUID;
  createdAt: ISODate;
}

export type SubscriptionTier = "free" | "supporter" | "premium" | "plus";
export type SubscriptionStatus = "active" | "past_due" | "canceled" | "paused";

export interface Subscription {
  id: UUID;
  userId: UUID;
  tier: SubscriptionTier;
  /** Absent from older backends. */
  planName?: string;
  status: SubscriptionStatus;
  provider: "paystack" | "stripe" | "mock";
  providerSubId: string;
  currentPeriodEnd: ISODate;
  priceNgn: number;
  createdAt: ISODate;
  /** Absent from older backends. */
  autoRenew?: boolean;
  nextChargeAt?: ISODate | null;
}

export interface ProductVariant {
  id: string;
  label: string;
  priceNgn: number;
  inventory: number;
}

export interface Product {
  id: UUID;
  slug: string;
  name: string;
  description: string;
  category: "jersey" | "apparel" | "accessory" | "digital" | "collectible";
  priceNgn: number;
  images: string[];
  variants: ProductVariant[];
  featured: boolean;
  active: boolean;
  teamId: UUID | null;
  inventory: number;
}

export type OrderStatus =
  | "pending"
  | "paid"
  | "processing"
  | "shipped"
  | "delivered"
  | "cancelled"
  | "refunded";

export interface OrderItem {
  productId: UUID;
  productName: string;
  variantId: string | null;
  variantLabel: string | null;
  qty: number;
  unitPriceNgn: number;
  thumbnailUrl: string;
}

export interface Order {
  id: UUID;
  userId: UUID;
  status: OrderStatus;
  items: OrderItem[];
  subtotalNgn: number;
  shippingNgn: number;
  /** What a discount code took off. Absent from older answers. */
  discountNgn?: number;
  totalNgn: number;
  shipping: {
    fullName: string;
    phone: string;
    address1: string;
    address2: string;
    city: string;
    state: string;
    country: string;
  };
  paymentProvider: "paystack" | "stripe";
  paymentRef: string;
  createdAt: ISODate;
  trackingNumber: string | null;
}

export type AdPlacement = "home_banner" | "stream_preroll" | "sidebar" | "between_content";

export interface Ad {
  id: UUID;
  placement: AdPlacement;
  mediaUrl: string;
  clickUrl: string;
  advertiser: string;
  active: boolean;
  startAt: ISODate;
  endAt: ISODate;
  weight: number;
  impressions: number;
  clicks: number;
}

export type NotificationType =
  | "stream_live"
  | "event_starting"
  | "new_vod"
  | "follow"
  | "order_update"
  | "subscription"
  | "system";

export interface NotificationItem {
  id: UUID;
  userId: UUID;
  type: NotificationType;
  title: string;
  body: string;
  imageUrl: string | null;
  linkUrl: string | null;
  readAt: ISODate | null;
  createdAt: ISODate;
}

export interface FeatureFlag {
  key: string;
  enabled: boolean;
  description: string;
}
