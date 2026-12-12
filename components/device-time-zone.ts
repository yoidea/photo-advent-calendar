"use client";
import { useEffect, useState } from "react";
import { DEFAULT_TIME_ZONE, deviceTimeZone } from "@/lib/time-zone";

export function useDeviceTimeZone() {
  // A deterministic initial value avoids using the server host's zone during SSR.
  const [timeZone, setTimeZone] = useState(DEFAULT_TIME_ZONE);
  useEffect(() => {
    const update = () => setTimeZone(deviceTimeZone());
    update();
    const timer = setInterval(update, 10000);
    window.addEventListener("focus", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);
  return timeZone;
}
