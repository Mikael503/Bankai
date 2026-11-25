"use client";

import { signOutAction } from "@/lib/server/actions";

export function LogoutButton() {
  return (
    <button className="btn-secondary text-xs" onClick={() => signOutAction()} type="button">
      Déconnexion
    </button>
  );
}
