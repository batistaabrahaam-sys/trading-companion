"use client";

import Link from "next/link";
import { toast } from "sonner";
import { UserMinus, Users } from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/panel";
import { Menu } from "@/components/ui/menu";
import { useSocial } from "@/lib/social/account";
import { socialErrorMessage } from "@/lib/social/errors";
import { profileHref } from "@/lib/social/format";
import { usePeopleList, useRemoveFollower } from "@/lib/social/people";
import type { SocialProfile } from "@/lib/social/types";
import { Avatar } from "../avatar";
import { FollowButton } from "../follow-button";

/** Followers or following of a profile, 30 at a time. */
export function PeopleDialog({
  owner,
  kind,
  onOpenChange,
}: {
  owner: SocialProfile;
  kind: "followers" | "following" | null;
  onOpenChange: (v: boolean) => void;
}) {
  const { userId } = useSocial();
  const q = usePeopleList(owner.id, kind ?? "followers", !!kind);
  const removeFollower = useRemoveFollower(userId);
  const people = (q.data?.pages.flat() ?? []).filter((r) => r.person);
  const mineFollowers = owner.id === userId && kind === "followers";

  return (
    <Dialog open={!!kind} onOpenChange={onOpenChange}>
      <DialogContent
        title={kind === "following" ? "Siguiendo" : "Seguidores"}
        description={`@${owner.username}`}
        className="max-w-md"
      >
        {q.isPending ? (
          <div className="space-y-3">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-11" />
            ))}
          </div>
        ) : q.isError ? (
          <p className="text-sm text-danger">{socialErrorMessage(q.error)}</p>
        ) : !people.length ? (
          <div className="grid place-items-center gap-2 py-8 text-center text-sm text-muted">
            <Users className="size-6" />
            {kind === "following"
              ? "Todavía no sigue a nadie."
              : "Todavía no tiene seguidores."}
          </div>
        ) : (
          <ul className="space-y-1" data-testid="people-list">
            {people.map((r) => {
              const p = r.person!;
              return (
                <li
                  key={p.id}
                  className="flex items-center gap-3 rounded-xl px-1.5 py-1.5"
                >
                  <Link
                    href={profileHref(p.username)}
                    onClick={() => onOpenChange(false)}
                    className="flex min-w-0 flex-1 items-center gap-3"
                  >
                    <Avatar profile={p} size={40} />
                    <span className="min-w-0">
                      <span className="block truncate text-[13px] font-medium">
                        {p.display_name}
                      </span>
                      <span className="block truncate text-[11px] text-muted">
                        @{p.username}
                      </span>
                    </span>
                  </Link>
                  <FollowButton id={p.id} />
                  {mineFollowers ? (
                    <Menu
                      items={[
                        {
                          label: "Eliminar seguidor",
                          icon: <UserMinus />,
                          danger: true,
                          onSelect: () =>
                            removeFollower.mutate(p.id, {
                              onSuccess: () =>
                                toast.success(
                                  `${p.display_name} ya no te sigue`,
                                ),
                              onError: (e) =>
                                toast.error(socialErrorMessage(e)),
                            }),
                        },
                      ]}
                    />
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
        {q.hasNextPage ? (
          <Button
            variant="ghost"
            size="sm"
            className="mt-3 w-full"
            disabled={q.isFetchingNextPage}
            onClick={() => void q.fetchNextPage()}
          >
            {q.isFetchingNextPage ? "Cargando…" : "Cargar más"}
          </Button>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
