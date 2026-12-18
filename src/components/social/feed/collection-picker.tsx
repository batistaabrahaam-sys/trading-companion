"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, FolderPlus, Loader2, Lock, Globe2 } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { sb, useSocial } from "@/lib/social/account";
import { socialErrorMessage } from "@/lib/social/errors";
import type { Collection } from "@/lib/social/types";

export type { Collection };

export function useMyCollections() {
  const { userId } = useSocial();
  return useQuery({
    queryKey: ["social", "collections", userId],
    queryFn: async () => {
      const { data, error } = await sb()
        .from("social_collections")
        .select("*")
        .eq("owner_id", userId)
        .order("updated_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Collection[];
    },
  });
}

/** Save a post or knowledge entry into one or more of my collections. */
export function CollectionPicker({
  itemType,
  itemId,
  onClose,
}: {
  itemType: "post" | "knowledge";
  itemId: string;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const cols = useMyCollections();
  const [title, setTitle] = useState("");
  const [pub, setPub] = useState(false);
  const inside = useQuery({
    queryKey: ["social", "collection-membership", itemType, itemId],
    queryFn: async () => {
      const { data, error } = await sb()
        .from("social_collection_items")
        .select("collection_id")
        .eq("item_type", itemType)
        .eq("item_id", itemId);
      if (error) throw error;
      return new Set((data ?? []).map((r) => r.collection_id as string));
    },
  });
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["social", "collections"] });
    void qc.invalidateQueries({
      queryKey: ["social", "collection-membership", itemType, itemId],
    });
    void qc.invalidateQueries({ queryKey: ["social", "collection-items"] });
  };
  const toggle = useMutation({
    mutationFn: async ({ id, add }: { id: string; add: boolean }) => {
      const q = sb().from("social_collection_items");
      const { error } = add
        ? await q.insert({
            collection_id: id,
            item_type: itemType,
            item_id: itemId,
          })
        : await q
            .delete()
            .eq("collection_id", id)
            .eq("item_type", itemType)
            .eq("item_id", itemId);
      if (error) throw error;
    },
    onSettled: refresh,
    onError: (e) => toast.error(socialErrorMessage(e)),
  });
  const create = useMutation({
    mutationFn: async () => {
      const { data, error } = await sb()
        .from("social_collections")
        .insert({ title: title.trim(), is_public: pub })
        .select("id")
        .single();
      if (error) throw error;
      const add = await sb()
        .from("social_collection_items")
        .insert({
          collection_id: data.id,
          item_type: itemType,
          item_id: itemId,
        });
      if (add.error) throw add.error;
    },
    onSuccess: () => {
      setTitle("");
      toast.success("Colección creada");
    },
    onSettled: refresh,
    onError: (e) => toast.error(socialErrorMessage(e)),
  });
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent
        title="Añadir a una colección"
        description="Organiza lo que quieres repasar. Las colecciones públicas aparecen en tu perfil."
        className="max-w-md"
      >
        <div className="space-y-3" data-testid="collection-picker">
          {cols.isPending ? (
            <div className="skeleton h-20 rounded-xl" />
          ) : cols.data?.length ? (
            <ul className="max-h-64 space-y-1 overflow-y-auto">
              {cols.data.map((c) => {
                const on = inside.data?.has(c.id) ?? false;
                return (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => toggle.mutate({ id: c.id, add: !on })}
                      aria-pressed={on}
                      className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left hover:bg-white/[0.05]"
                    >
                      <span
                        className={`grid size-5 place-items-center rounded-md border ${on ? "border-accent bg-accent text-black" : "border-white/20"}`}
                      >
                        {on && <Check className="size-3.5" strokeWidth={3} />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-medium">
                          {c.title}
                        </span>
                        <span className="text-[11px] text-muted">
                          {c.item_count} elementos
                        </span>
                      </span>
                      {c.is_public ? (
                        <Globe2 className="size-3.5 text-muted" />
                      ) : (
                        <Lock className="size-3.5 text-muted" />
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-sm text-muted">
              Todavía no tienes colecciones. Crea la primera:
            </p>
          )}
          <form
            className="glass-inset space-y-2.5 rounded-xl p-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (title.trim()) create.mutate();
            }}
          >
            <Input
              placeholder="Nueva colección, p. ej. «Order blocks»"
              value={title}
              maxLength={60}
              onChange={(e) => setTitle(e.target.value)}
              data-testid="collection-title"
            />
            <div className="flex items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-xs text-muted">
                <Switch
                  checked={pub}
                  onCheckedChange={setPub}
                  aria-label="Colección pública"
                />{" "}
                Pública en mi perfil
              </label>
              <Button
                type="submit"
                size="sm"
                variant="primary"
                disabled={!title.trim() || create.isPending}
              >
                {create.isPending ? (
                  <Loader2 className="animate-spin" />
                ) : (
                  <FolderPlus />
                )}{" "}
                Crear y añadir
              </Button>
            </div>
          </form>
        </div>
      </DialogContent>
    </Dialog>
  );
}
