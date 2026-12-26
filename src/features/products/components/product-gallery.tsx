"use client";

import { ImageOff } from "lucide-react";
import Image from "next/image";
import { useState } from "react";

import { cn } from "@/lib/utils";

import type { ProductImage } from "../types";

export function ProductGallery({ images }: { images: readonly ProductImage[] }) {
  const [selected, setSelected] = useState(0);
  const current = images[selected] ?? images[0];

  return (
    <div className="flex flex-col gap-3">
      <div className="relative flex aspect-square items-center justify-center overflow-hidden rounded-[2rem] border bg-gradient-to-br from-secondary via-card to-signal-soft shadow-card">
        {current ? (
          <Image
            src={current.src}
            alt={current.alt}
            fill
            unoptimized
            priority
            sizes="(min-width: 768px) 50vw, 100vw"
            className="object-contain p-4"
          />
        ) : (
          <div className="flex flex-col items-center gap-2 text-muted-foreground">
            <ImageOff aria-hidden="true" className="size-12" />
            <p>لسه مفيش صورة للمنتج ده</p>
          </div>
        )}
      </div>
      {images.length > 1 && (
        <ul className="flex flex-wrap gap-2">
          {images.map((image, index) => (
            <li key={image.src}>
              <button
                type="button"
                onClick={() => setSelected(index)}
                aria-pressed={index === selected}
                aria-label={`عرض الصورة: ${image.alt}`}
                className={cn(
                  "relative size-20 overflow-hidden rounded-2xl border bg-card",
                  index === selected && "border-2 border-primary",
                )}
              >
                <Image src={image.src} alt="" fill unoptimized sizes="80px" className="object-contain p-1" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
