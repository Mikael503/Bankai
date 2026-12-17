"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { parentSignOut } from "@/lib/server/parent-actions";

export function ParentLogoutButton() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <button
      type="button"
      className="btn-secondary text-xs"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          await parentSignOut();
          router.refresh();
        })
      }
    >
      {pending ? "Déconnexion…" : "Se déconnecter"}
    </button>
  );
}
