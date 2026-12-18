"use client";

import { Loader2, UserCheck, UserPlus, Clock } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useSocial } from "@/lib/social/account";
import { useFollow, useRelationship } from "@/lib/social/people";
import { socialErrorMessage } from "@/lib/social/errors";
import { cn } from "@/lib/utils";

/** Follow / Following / Requested, with the request flow of private accounts. */
export function FollowButton({
  id,
  size = "sm",
  className,
}: {
  id: string;
  size?: "sm" | "md";
  className?: string;
}) {
  const { userId } = useSocial();
  const rel = useRelationship(userId, id);
  const follow = useFollow(userId);
  if (id === userId) return null;
  const state = rel.data?.following ?? "none";
  const busy = rel.isPending || follow.isPending;
  const label =
    state === "accepted"
      ? "Siguiendo"
      : state === "pending"
        ? "Solicitado"
        : rel.data?.followsMe
          ? "Seguir también"
          : "Seguir";
  return (
    <Button
      size={size}
      variant={state === "none" ? "primary" : "outline"}
      disabled={busy || rel.data?.blocked}
      className={cn("min-w-24", className)}
      data-testid="follow-button"
      data-state={state}
      aria-pressed={state !== "none"}
      onClick={() =>
        follow.mutate(
          { id, follow: state === "none" },
          { onError: (e) => toast.error(socialErrorMessage(e)) },
        )
      }
    >
      {busy ? (
        <Loader2 className="animate-spin" />
      ) : state === "accepted" ? (
        <UserCheck />
      ) : state === "pending" ? (
        <Clock />
      ) : (
        <UserPlus />
      )}
      {label}
    </Button>
  );
}
