"use client";
import { useEffect } from "react";

export default function PwaRegister() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const workers = navigator.serviceWorker;
    let controller = workers.controller;
    let refreshing = false;
    let disposed = false;
    let timer;

    function onChange() {
      const previous = controller;
      controller = workers.controller;
      // The first install claims the open page. Reloading then resets in-progress forms.
      if (!previous || !controller || controller === previous || refreshing) return;
      refreshing = true;
      window.location.reload();
    }

    workers.addEventListener("controllerchange", onChange);
    // Registration already checks for updates. Don't race it with a second fetch.
    workers.register("/sw.js?v=20.4.7", { updateViaCache: "none" })
      .then(registration => {
        if (disposed) return;
        timer = setInterval(() => {
          if (navigator.onLine !== false) registration.update().catch(() => {});
        }, 60 * 60 * 1000);
      })
      .catch(() => {}); // Browsing and booking work without offline support.

    return () => {
      disposed = true;
      clearInterval(timer);
      workers.removeEventListener("controllerchange", onChange);
    };
  }, []);
  return null;
}
