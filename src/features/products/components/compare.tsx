"use client";

import { Check, Scale, Trash2, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import {
  COMPARE_EVENT,
  COMPARE_STORAGE_KEY,
  MAX_COMPARE,
  MIN_COMPARE,
  parseCompare,
  toggleCompare,
  type CompareItem,
} from "../compare";

function readCompare(): CompareItem[] {
  try {
    return parseCompare(window.localStorage.getItem(COMPARE_STORAGE_KEY));
  } catch {
    return [];
  }
}

function writeCompare(list: CompareItem[]) {
  try {
    window.localStorage.setItem(COMPARE_STORAGE_KEY, JSON.stringify(list));
  } catch {
    /* storage unavailable: selection still works for this page */
  }
  window.dispatchEvent(new CustomEvent(COMPARE_EVENT));
}

export function useCompare() {
  const [list, setList] = useState<CompareItem[]>([]);
  useEffect(() => {
    const sync = () => setList(readCompare());
    sync();
    window.addEventListener(COMPARE_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(COMPARE_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  const toggle = useCallback((item: CompareItem) => {
    const result = toggleCompare(readCompare(), item);
    if (!result.full) writeCompare(result.list);
    return result;
  }, []);
  const remove = useCallback((slug: string) => {
    writeCompare(readCompare().filter((entry) => entry.slug !== slug));
  }, []);
  const clear = useCallback(() => writeCompare([]), []);
  const add = useCallback((item: CompareItem) => {
    const current = readCompare();
    if (current.some((entry) => entry.slug === item.slug) || current.length >= MAX_COMPARE) return;
    writeCompare([...current, item]);
  }, []);
  return { list, toggle, remove, clear, add };
}

export function CompareToggle({
  item,
  withLabel = false,
  className,
  tooltipSide = "top",
}: {
  item: CompareItem;
  withLabel?: boolean;
  className?: string;
  /** "bottom" when the toggle sits at a card's top corner (tooltip below it). */
  tooltipSide?: "top" | "bottom";
}) {
  const { list, toggle } = useCompare();
  const [full, setFull] = useState(false);
  const selected = list.some((entry) => entry.slug === item.slug);
  return (
    <span className="relative inline-flex">
      <Button
        type="button"
        variant={selected ? "default" : "outline"}
        size={withLabel ? "default" : "icon"}
        aria-pressed={selected}
        aria-label={selected ? `إزالة ${item.name} من المقارنة` : `إضافة ${item.name} للمقارنة`}
        className={cn("min-h-11 min-w-11", withLabel && "px-4", className)}
        onClick={() => {
          const result = toggle(item);
          setFull(result.full);
          if (result.full) window.setTimeout(() => setFull(false), 2500);
        }}
      >
        {selected ? <Check aria-hidden="true" className="size-5" /> : <Scale aria-hidden="true" className="size-5" />}
        {withLabel && (selected ? "في المقارنة" : "قارن")}
      </Button>
      {full && (
        <span
          role="status"
          className={cn(
            "absolute z-20 w-40 max-w-[calc(100vw-2rem)] rounded-lg bg-card p-2 text-xs font-bold shadow-raised",
            tooltipSide === "bottom" ? "end-0 top-full mt-2" : "start-0 bottom-full mb-2",
          )}
        >
          المقارنة آخرها {MAX_COMPARE} منتجات، شيل واحد وحط غيره.
        </span>
      )}
    </span>
  );
}

export function CompareBar() {
  const { list, remove, clear } = useCompare();
  if (list.length === 0) return null;
  const ready = list.length >= MIN_COMPARE;
  return (
    <div className="compare-bar fixed inset-x-3 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-40 transition-[opacity,transform,visibility] duration-300 md:inset-x-auto md:bottom-5 md:end-5 md:w-[26rem]">
      <div className="card-glass flex items-center gap-2 rounded-2xl p-2.5 shadow-raised animate-in fade-in slide-in-from-bottom-3 motion-reduce:animate-none">
        <div className="flex -space-x-2 space-x-reverse">
          {list.map((item) => (
            <span key={item.slug} className="relative size-11 overflow-hidden rounded-xl border border-border bg-card">
              {item.image ? (
                <Image src={item.image} alt="" fill unoptimized sizes="44px" className="object-contain p-1" />
              ) : (
                <Scale aria-hidden="true" className="m-3 size-5 text-primary" />
              )}
              <button
                type="button"
                onClick={() => remove(item.slug)}
                aria-label={`إزالة ${item.name} من المقارنة`}
                className="absolute inset-0 flex items-start justify-end p-0.5 text-destructive"
              >
                <X aria-hidden="true" className="size-3.5 rounded-full bg-card/90" />
              </button>
            </span>
          ))}
        </div>
        <p className="min-w-0 flex-1 text-sm font-black">
          المقارنة ({list.length}/{MAX_COMPARE})
          {!ready && <span className="block text-xs font-bold text-muted-foreground">اختار منتج كمان عشان تقارن</span>}
        </p>
        <Button type="button" variant="ghost" size="icon" className="min-h-11 min-w-11" onClick={clear} aria-label="مسح المقارنة">
          <Trash2 aria-hidden="true" className="size-5" />
        </Button>
        {ready ? (
          <Button asChild className="min-h-11 px-4">
            <Link href="/compare">قارن دلوقتي</Link>
          </Button>
        ) : (
          <Button type="button" disabled className="min-h-11 px-4">قارن دلوقتي</Button>
        )}
      </div>
    </div>
  );
}
