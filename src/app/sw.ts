/// <reference no-default-lib="true" />
/// <reference lib="esnext" />
/// <reference lib="webworker" />

import { defaultCache } from "@serwist/turbopack/worker";
import type { PrecacheEntry, SerwistGlobalConfig } from "serwist";
import {
    CacheableResponsePlugin,
    ExpirationPlugin,
    NetworkFirst,
    NetworkOnly,
    Serwist,
    StaleWhileRevalidate
} from "serwist";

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
      // Never SW-cache authenticated tRPC responses (personal data). The IDB
      // store layer already serves them local-first (SWR); a cached copy here
      // can hand initialize() pre-edit state on a slow network. (audit G1)
      matcher: ({ sameOrigin, url: { pathname } }) =>
        sameOrigin && pathname.startsWith("/api/trpc"),
      method: "GET",
      handler: new NetworkOnly(),
    },
    {
      matcher: ({ request }) => request.mode === "navigate",
      // Use NetworkFirst with a timeout. 
      // If the network takes > 3s, it "bails" and triggers the offline UI.
      handler: new NetworkFirst({
        networkTimeoutSeconds: 3, 
        cacheName: "pages-cache",
      }), 
    },
    {
      // Optimized R2 card artwork (.avif) is not matched by defaultCache's static-image-assets regex.
      matcher: ({ url }) =>
        url.hostname === "assets.cardledger.io" &&
        url.pathname.startsWith("/optimized/") &&
        url.pathname.endsWith(".avif"),
      handler: new StaleWhileRevalidate({
        cacheName: "card-artwork-avif",
        plugins: [
          new CacheableResponsePlugin({
            statuses: [0, 200],
          }),
          new ExpirationPlugin({
            maxEntries: 500,
            maxAgeSeconds: 60 * 60 * 24 * 30,
            maxAgeFrom: "last-used",
          }),
        ],
      }),
    },
    {
      // Google OAuth avatar URLs have no file extension, so defaultCache skips them.
      matcher: ({ url }) =>
        url.hostname === "lh3.googleusercontent.com" ||
        url.hostname === "cdn.discordapp.com",
      handler: new StaleWhileRevalidate({
        cacheName: "oauth-avatars",
        plugins: [
          new CacheableResponsePlugin({
            statuses: [0, 200],
          }),
          new ExpirationPlugin({
            maxEntries: 16,
            maxAgeSeconds: 60 * 60 * 24 * 30,
          }),
        ],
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