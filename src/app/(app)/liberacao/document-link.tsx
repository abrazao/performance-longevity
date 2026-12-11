"use client";
import { useTransition } from "react";
import { clearanceDocumentUrl } from "@/features/clearance/actions";

export function DocumentLink({ id }: { id: string }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      className="text-sm font-semibold text-primary underline"
      disabled={pending}
      onClick={() => start(async () => {
        const url = await clearanceDocumentUrl(id);
        if (url) window.open(url, "_blank", "noopener");
      })}
    >
      {pending ? "Abrindo…" : "Ver documento"}
    </button>
  );
}
