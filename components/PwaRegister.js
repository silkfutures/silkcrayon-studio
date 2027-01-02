"use client";
import { useEffect } from "react";

export default function PwaRegister() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const workers = navigator.serviceWorker;
    let controller = workers.controller;
    let refreshing = false;
    let disposed = false;
    let registration;
    let updating = false;
    let lastUpdate = Date.now();
    let timer;

    function checkForUpdate() {
      if (disposed || !registration || updating || document.hidden || navigator.onLine === false) return;
      // iOS can deliver several resume events together. Registration also checks once on mount.
      if (Date.now() - lastUpdate < 60 * 1000) return;
      lastUpdate = Date.now();
      updating = true;
      Promise.resolve().then(() => registration.update()).catch(() => {}).finally(() => { updating = false; });
    }

    function onChange() {
      const previous = controller;
      controller = workers.controller;
      // The first install claims the open page. Reloading then resets in-progress forms.
      if (!previous || !controller || controller === previous || refreshing) return;
      refreshing = true;
      window.location.reload();
    }

    workers.addEventListener("controllerchange", onChange);
    document.addEventListener("visibilitychange", checkForUpdate);
    window.addEventListener("pageshow", checkForUpdate);
    window.addEventListener("online", checkForUpdate);
    // Registration already checks for updates. Don't race it with a second fetch.
    workers.register("/sw.js?v=20.12.43", { updateViaCache: "none" })
      .then(result => {
        if (disposed) return;
        registration = result;
        lastUpdate = Date.now();
        timer = setInterval(checkForUpdate, 60 * 60 * 1000);
      })
      .catch(() => {}); // Browsing and booking work without offline support.

    return () => {
      disposed = true;
      clearInterval(timer);
      workers.removeEventListener("controllerchange", onChange);
      document.removeEventListener("visibilitychange", checkForUpdate);
      window.removeEventListener("pageshow", checkForUpdate);
      window.removeEventListener("online", checkForUpdate);
    };
  }, []);
  return null;
}
