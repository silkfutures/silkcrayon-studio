"use client";
import { useEffect, useRef, useState } from "react";

const playlist = "5IuKX22eXsbJFApMV3c74z";

export default function StudioPlaylist() {
  const holder = useRef(null);
  const [load, setLoad] = useState(false);
  useEffect(() => {
    if (!("IntersectionObserver" in window)) { setLoad(true); return; }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setLoad(true);
        observer.disconnect();
      }
    }, { rootMargin: "180px" });
    observer.observe(holder.current);
    return () => observer.disconnect();
  }, []);
  return <div className="studioPlaylist" ref={holder}>
    {load && <iframe src={"https://open.spotify.com/embed/playlist/" + playlist + "?theme=0"}
      title="Recorded at Silkcrayon playlist" width="100%" height="352" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" />}
    <a href={"https://open.spotify.com/playlist/" + playlist} target="_blank" rel="noreferrer">Open the playlist on Spotify ↗</a>
  </div>;
}
