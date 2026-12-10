"use client";
import { useTransition } from "react";
import { logWater } from "@/features/nutrition/actions";

export function WaterButtons() {
  const [pending, start] = useTransition();
  return (
    <div className="flex gap-2">
      {[200, 300, 500].map((ml) => <button key={ml} className="btn-ghost flex-1" disabled={pending} onClick={() => start(() => logWater(ml))}>+{ml} ml</button>)}
    </div>
  );
}
