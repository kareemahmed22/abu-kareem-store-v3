import Image from "next/image";

import { heroBannerAlt, heroBannerSrc } from "./hero-banner";

/**
 * Owner banner in a cinematic glass frame: cyan glow rim and soft shadow
 * bridge the green/gold artwork with the blue hero, a slow light sweep
 * crosses it, and the whole card levitates gently. No floating chips —
 * the banner already carries the name and services, and chips would cover
 * the owner's face. Motion is disabled under prefers-reduced-motion.
 */
export function HeroVisual() {
  return (
    <div className="animate-rise-slow relative mx-auto w-full max-w-xl [animation-delay:300ms] lg:max-w-none">
      {/* Halo behind the frame so the banner sits in the hero light. */}
      <div
        aria-hidden="true"
        className="absolute -inset-3 rounded-[2rem] bg-[radial-gradient(closest-side,rgb(34_211_238/0.3),rgb(37_99_235/0.14)_55%,transparent)] sm:-inset-4"
      />
      <div className="animate-float-late relative">
        <div className="relative overflow-hidden rounded-[1.5rem] bg-gradient-to-bl from-cyan-300/70 via-white/15 to-amber-400/70 p-[1.5px] shadow-signal sm:rounded-[2rem]">
          <div className="card-glass relative overflow-hidden rounded-[calc(1.5rem-1.5px)] p-1.5 sm:rounded-[calc(2rem-1.5px)] sm:p-2">
          <div className="relative aspect-[1024/533] overflow-hidden rounded-[1.15rem] sm:rounded-[1.6rem]">
            <Image
              src={heroBannerSrc}
              alt={heroBannerAlt}
              width={1024}
              height={533}
              priority
              fetchPriority="high"
              sizes="(min-width: 1024px) 40vw, 100vw"
              className="size-full object-cover"
            />
            {/* Cinematic sheen: one slow sweep, then rest. */}
            <div
              aria-hidden="true"
              className="animate-banner-shine pointer-events-none absolute inset-0 bg-gradient-to-l from-transparent via-white/18 to-transparent"
            />
            {/* Bottom fade into the hero so the frame edge feels lit, not pasted. */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-1/4 bg-gradient-to-t from-[#030d1d]/45 to-transparent"
            />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
