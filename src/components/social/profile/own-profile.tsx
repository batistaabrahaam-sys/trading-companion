"use client";

import { useSocial } from "@/lib/social/account";
import { ProfileView } from "./profile-view";

/** /app/social/profile: your own profile without a redirect. */
export function OwnProfile() {
  const { profile } = useSocial();
  return <ProfileView username={profile.username} />;
}
