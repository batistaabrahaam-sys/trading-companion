/** Row shapes of the Social Hub tables (see supabase/migrations/0007+). */

export type Visibility = "public" | "private";
export type DmPolicy = "everyone" | "following" | "mutual" | "nobody";

export interface SocialProfile {
  id: string;
  username: string;
  display_name: string;
  bio: string;
  avatar_path: string | null;
  banner_path: string | null;
  interests: string[];
  visibility: Visibility;
  dm_policy: DmPolicy;
  followers_count: number;
  following_count: number;
  posts_count: number;
  created_at: string;
  updated_at: string;
}

/** Account flags of the signed-in user only (social_me RPC). */
export interface SocialMe {
  member: boolean;
  /** 14-17: protected account (private, mutual-only messages, listener in live rooms) */
  protected: boolean;
  staff: boolean;
  /** created in the last 24 h: links and messages to strangers are limited */
  new_account: boolean;
  /** set while the moderation team has suspended the account: it can read but not write */
  suspended_until?: string | null;
}

export interface SocialFollow {
  follower_id: string;
  followee_id: string;
  status: "accepted" | "pending";
  created_at: string;
}

export type NotificationType =
  | "follow"
  | "follow_request"
  | "follow_accept"
  | "like"
  | "comment"
  | "reply"
  | "repost"
  | "mention"
  | "message_request"
  | "group_invite"
  | "community_invite"
  | "community_request"
  | "community_accept"
  | "community"
  | "event"
  | "challenge"
  | "badge"
  | "story_reaction"
  | "story_reply"
  | "answer"
  | "live"
  | "moderation";

export interface SocialNotification {
  id: string;
  user_id: string;
  actor_id: string | null;
  type: NotificationType;
  entity: Record<string, string>;
  read_at: string | null;
  created_at: string;
}

export type ReportTarget =
  | "user"
  | "post"
  | "comment"
  | "message"
  | "channel_message"
  | "community"
  | "story"
  | "knowledge"
  | "answer"
  | "live_room"
  | "challenge";

export type ReportReason =
  | "spam"
  | "scam"
  | "impersonation"
  | "harassment"
  | "minor_safety"
  | "inappropriate"
  | "misleading_profit"
  | "violence"
  | "other";

/** A saved-items list. Private unless `is_public`. */
export interface Collection {
  id: string;
  owner_id: string;
  title: string;
  description: string;
  is_public: boolean;
  item_count: number;
  created_at: string;
  updated_at: string;
}
