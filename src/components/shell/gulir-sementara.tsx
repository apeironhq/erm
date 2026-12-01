"use client";

import * as React from "react";

const JEDA = 900;

export function GulirSementara() {
  React.useEffect(() => {
    const timer = new WeakMap<Element, number>();
    const saatGulir = (e: Event) => {
      const el = e.target instanceof Element ? e.target : document.scrollingElement;
      if (!el) return;
      el.classList.add("menggulir");
      window.clearTimeout(timer.get(el));
      timer.set(
        el,
        window.setTimeout(() => el.classList.remove("menggulir"), JEDA),
      );
    };
    document.addEventListener("scroll", saatGulir, { capture: true, passive: true });
    return () => document.removeEventListener("scroll", saatGulir, { capture: true });
  }, []);
  return null;
}
