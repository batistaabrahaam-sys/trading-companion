/** Public channel data, exactly as returned by the YouTube Data API v3. */
export interface ChannelProfile {
  id: string;
  title: string;
  handle: string | null;
  description: string;
  avatarUrl: string | null;
  bannerUrl: string | null;
  /** null when the channel hides it */
  subscriberCount: number | null;
  videoCount: number | null;
  uploadsPlaylistId: string;
  url: string;
  publishedAt: string | null;
}

export interface VideoItem {
  id: string;
  channelId: string;
  channelTitle: string;
  title: string;
  description: string;
  publishedAt: string;
  thumbnailUrl: string | null;
  durationSec: number;
  url: string;
  /** "none" for normal uploads; "upcoming" / "live" for scheduled or live streams */
  live: "none" | "upcoming" | "live";
}

export interface VideoPage {
  videos: VideoItem[];
  /** uploads in this page that are not public or no longer exist (never shown, never guessed) */
  skipped: number;
  nextPageToken: string | null;
  /** YouTube's count of items in the uploads playlist (includes ones we skip) */
  totalResults: number | null;
}

export interface Library {
  channel: ChannelProfile;
  videos: VideoItem[];
  /** every page of the uploads playlist was read */
  complete: boolean;
  skipped: number;
  fetchedAt: string;
}

/** Structured AI Video Companion answer (references verified by the server). */
export interface VideoAnswer {
  from_video: {
    status: "found" | "partial" | "not_found" | "no_transcript";
    explanation: string;
    references: { start_sec: number; quote: string | null; verified: "quote" | "time" }[];
  };
  simple_explanation: string;
  additional_info: string | null;
  suggested_questions: string[];
}
