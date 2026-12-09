// CineStream service worker — lets the app shell open offline and keeps
// already-seen posters/thumbnails available without internet. It cannot
// store the movies themselves (they stream live from YouTube).
const SHELL_CACHE = "cinestream-shell-v2";
const IMAGE_CACHE = "cinestream-images-v1";
const SHELL_FILES = ["./", "./index.html"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => cache.addAll(SHELL_FILES))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== SHELL_CACHE && key !== IMAGE_CACHE)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);

  // App shell: ALWAYS try the network first, so updates (new features)
  // show immediately when there's internet. Only falls back to the saved
  // copy when there's genuinely no connection.
  if (url.origin === self.location.origin) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          caches.open(SHELL_CACHE).then((cache) => cache.put(req, res.clone()));
          return res;
        })
        .catch(() => caches.match(req))
    );
    return;
  }

  // Movie poster thumbnails (YouTube/Google images): cache as they're seen.
  if (url.hostname.includes("ytimg.com") || url.hostname.includes("googleusercontent.com")) {
    event.respondWith(
      caches.open(IMAGE_CACHE).then((cache) =>
        cache.match(req).then((cached) => {
          if (cached) return cached;
          return fetch(req)
            .then((res) => {
              cache.put(req, res.clone());
              return res;
            })
            .catch(() => cached);
        })
      )
    );
    return;
  }

  // Everything else (the YouTube search API, the video player itself)
  // always needs a live connection, so just let it go to the network.
});