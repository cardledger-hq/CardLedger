/// <reference no-default-lib="true" />
/// <reference lib="esnext" />
/// <reference lib="webworker" />

import { defaultCache } from "@serwist/turbopack/worker";
import type { PrecacheEntry, SerwistGlobalConfig } from "serwist";
import { NetworkFirst, NetworkOnly, Serwist } from "serwist";

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching: [
    {
      matcher: ({ request }) => request.mode === "navigate",
      // Use NetworkFirst with a timeout. 
      // If the network takes > 3s, it "bails" and triggers the offline UI.
      handler: new NetworkFirst({
        networkTimeoutSeconds: 3, 
        cacheName: "pages-cache",
      }), 
    },
    ...defaultCache,
  ],
  fallbacks: {
    entries: [
      {
        url: "/~offline",
        matcher({ request }) {
          return request.destination === "document";
        },
      },
    ],
  },
});

// Never intercept SSE event streams (/stream) — NetworkFirst would timeout or throw no-response errors.
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  const accept = event.request.headers.get("accept") ?? "";
  if (url.pathname === "/stream" || accept.includes("text/event-stream")) {
    event.stopImmediatePropagation();
  }
});

serwist.addEventListeners();