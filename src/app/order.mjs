/* THE APP, IN ORDER — v1.0 · 2026-10-31 (the flatten).
   public/index.html is these files joined top to bottom with nothing between them
   (src/assemble.mjs). Order matters: the parts share one page and one script scope,
   so a const must come before its first use and later CSS wins. New file → add it
   here where it belongs, under its feature. Nothing else decides the order. */
export const APP = [

  // shell
  "shell/head.html",

  // styles
  "styles/base.css",
  "styles/profile.css",
  "styles/studio-ui.css",
  "styles/chat.css",
  "styles/compose.css",
  "styles/dialogs.css",
  "styles/editor.css",
  "styles/event.css",
  "styles/icons.css",
  "styles/kit.css",
  "styles/listing.css",
  "styles/media.css",
  "styles/motion.css",
  "styles/music.css",
  "styles/notifs.css",
  "styles/nowplaying.css",
  "styles/onboard.css",
  "styles/places.css",
  "styles/playlists.css",
  "styles/post.css",
  "styles/profile2.css",
  "styles/sell.css",
  "styles/shop.css",
  "styles/market.css",
  "styles/sizes.css",
  "styles/soft.css",
  "styles/updating.css",
  "styles/echo.css",
  "styles/side.css",
  "styles/wide.css",
  "styles/glass.css",      // what floats is see-through and frosted (design language, 2026-12-23) — last, so it wins ties

  // shell
  "shell/body.html",

  // state — first, so every screen's variables exist before any script runs
  "state/state.js",

  // core
  "core/device.js",
  "core/icons.js",
  "core/theme-labs-api.js",
  "core/updating.js",
  "core/here.js",

  // media
  "media/images.js",

  // core
  "core/kit.js",
  "core/landed.js",

  // state
  "state/state-ui.js",

  // core
  "core/dialogs.js",

  // media
  "media/upload.js",
  "media/pick.js",        // the file picker, outside the screen (2026-11-04: an iPhone lost picked photos to a repaint)

  // nav
  "nav/motion.js",
  "nav/motion-live.js",    // ARRIVE · ANSWER · LAND — the app's motion rules, applied everywhere (2026-11-05)
  "nav/glass.js",          // a conversation ends above its glass composer
  "nav/back.js",
  "nav/render-nav.js",
  "nav/side.js",

  // messages
  "messages/kit.js",
  "messages/inbox.js",
  "messages/wire.js",
  "messages/sheets.js",
  "messages/live.js",
  "messages/labs.js",
  "messages/search.js",

  // echo
  "echo/echo.js",

  // showroom
  "showroom/gallery.js",

  // gate
  "gate/logic.js",
  "gate/oauth.js",
  "gate/screens.js",
  "gate/tour.js",
  "gate/getstarted.js",

  // labs
  "labs/places.js",

  // showroom
  "showroom/showroom.js",
  "showroom/views.js",

  // posts
  "posts/archive-posts.js",
  "posts/report.js",       // Report on any post that isn't yours (2026-11-04)
  "posts/comments.js",
  "posts/extras.js",

  // music
  "music/nowplaying.js",
  "music/player.js",
  "music/playlists.js",
  "music/tracks.js",

  // market
  "market/detail-sell.js",
  "market/listing.js",
  "market/sell-specs.js",
  "market/sell-variants.js",
  "market/sell-walk.js",

  // profile
  "profile/edit.js",
  "profile/profile.js",

  // core
  "core/wire.js",

  // market
  "market/bag.js",

  // events
  "events/screen.js",
  "events/wire.js",
  "events/poll.js",

  // market
  "market/share.js",
  "market/browse.js",
  "market/market.js",

  // notifications
  "notifications/notifs.js",

  // market
  "market/order-done.js",

  // core
  "core/panels.js",

  // compose
  "compose/composer-ig.js",
  "compose/composer.js",
  "compose/composer-walk.js",

  // media
  "media/img-fallback.js",

  // instagram
  "instagram/inapp.js",

  // media
  "media/media.js",
  "posts/post-next.js",    // an opened post leads on: its lab, More from @artist, Next piece (2026-11-15)

  // compose
  "compose/preview.js",
  "compose/photo-edit.js",
  "compose/post-edit.js",
  "compose/post-mixed.js",
  "compose/queue.js",

  // instagram
  "instagram/story-share.js",

  // compose
  "compose/video-edit.js",

  // core
  "core/address.js",

  // feed
  "feed/feed-boot.js",

  // core
  "core/glitch.js",

  // ui-signals — how the app is used, as counts (after glitch: wraps fetch after it)
  "ui-signals/signals.js",

  // shell
  "shell/tail.html",
];
