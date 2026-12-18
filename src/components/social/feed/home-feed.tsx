"use client";

import { useState } from "react";
import Link from "next/link";
import { Compass, UserPlus } from "lucide-react";
import { Segmented } from "@/components/ui/segmented";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/panel";
import { Composer } from "./composer";
import { PostList } from "./post-list";
import { StoryTray } from "../moments/story-tray";

/** Home: Moments tray, composer and the Following / Discover feeds. */
export function HomeFeed() {
  const [tab, setTab] = useState<"following" | "discover">("following");
  return (
    <div className="space-y-4">
      <StoryTray />
      <Composer collapsible />
      <Segmented
        value={tab}
        onChange={setTab}
        className="w-full [&>button]:flex-1"
        options={[
          { value: "following", label: "Following" },
          { value: "discover", label: "Discover" },
        ]}
      />
      {tab === "following" ? (
        <PostList
          key="following"
          feed={{ type: "following" }}
          empty={
            <div className="glass">
              <EmptyState
                icon={<UserPlus />}
                title="Tu feed está esperando"
                description="Sigue a otras personas o publica algo para empezar. En Discover tienes lo más interesante de la comunidad."
                action={
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => setTab("discover")}
                  >
                    <Compass /> Ir a Discover
                  </Button>
                }
              />
            </div>
          }
        />
      ) : (
        <PostList
          key="discover"
          feed={{ type: "discover" }}
          empty={
            <div className="glass">
              <EmptyState
                icon={<Compass />}
                title="Aún no hay publicaciones recientes"
                description="Comparte lo que estás aprendiendo y ayuda a arrancar la comunidad."
                action={
                  <Button asChild variant="outline" size="sm">
                    <Link href="/app/social/explore">
                      Explorar personas y temas
                    </Link>
                  </Button>
                }
              />
            </div>
          }
        />
      )}
    </div>
  );
}
