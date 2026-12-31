"use client";

import { useEffect } from "react";

/**
 * Reveals `[data-reveal]` elements as they scroll into view.
 *
 * Content is only hidden after this runs (it adds `reveal-ready` to
 * <html>), so no-JS visitors and the static export always see everything.
 * A MutationObserver picks up items added later, e.g. product filtering.
 * Reduced-motion users get everything immediately.
 *
 * It also pauses the site's infinite decorative animations (ticker,
 * floating chips, signal rings…) while they are off screen: left running,
 * they kept repainting during scroll and were a main source of jank on
 * weaker computers.
 */
const INFINITE_ANIMATIONS =
  ".animate-float, .animate-float-late, .animate-signal-ring, .animate-ticker, .animate-arc-pulse, .animate-banner-shine";

export function ScrollReveal() {
  useEffect(() => {
    const root = document.documentElement;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      root.classList.remove("reveal-ready");
      return;
    }

    root.classList.add("reveal-ready");

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-revealed");
            observer.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.08, rootMargin: "0px 0px -6% 0px" },
    );

    const animationObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          (entry.target as HTMLElement).style.animationPlayState = entry.isIntersecting
            ? ""
            : "paused";
        }
      },
      { rootMargin: "80px 0px" },
    );

    const watch = (scope: ParentNode) => {
      scope
        .querySelectorAll("[data-reveal]:not(.is-revealed)")
        .forEach((element) => observer.observe(element));
      scope
        .querySelectorAll(INFINITE_ANIMATIONS)
        .forEach((element) => animationObserver.observe(element));
    };

    watch(document);

    const mutations = new MutationObserver((records) => {
      for (const record of records) {
        record.addedNodes.forEach((node) => {
          if (node instanceof Element) {
            if (node.matches("[data-reveal]")) observer.observe(node);
            if (node.matches(INFINITE_ANIMATIONS)) animationObserver.observe(node);
            watch(node);
          }
        });
      }
    });
    mutations.observe(document.body, { childList: true, subtree: true });

    return () => {
      observer.disconnect();
      animationObserver.disconnect();
      mutations.disconnect();
      root.classList.remove("reveal-ready");
    };
  }, []);

  return null;
}
