/* THE SERVER, IN ORDER — v1.0 · 2026-10-31 (the flatten).
   src/server.runtime.js is these files joined top to bottom with nothing between
   them (src/assemble.mjs). Order matters: one module scope, so a const must come
   before its first use and routes register in this order. New file → add it here
   under its feature. Nothing else decides the order. */
export const SERVER = [

  // core
  "core/boot.js",
  "core/guard.js",
  "core/headers.js",

  // trust
  "trust/honest.js",

  // core
  "core/json.js",
  "core/look.js",
  "core/move.js",

  // auth
  "auth/passwords.js",

  // trust
  "trust/signals.js",
  "trust/turnstile.js",
  "trust/visits.js",

  // auth
  "auth/auth-feed.js",

  // posts
  "posts/extras.js",

  // uploads
  "uploads/upload-dm-notifications.js",
  "uploads/big-video.js",
  "uploads/chunks.js",

  // admin
  "admin/mods.js",
  "admin/measures.js",   // the dictionary: one meaning for every number (2026-11-15)
  "admin/dashboard.js",
  "admin/controls-backups.js",
  "admin/verify-nudge.js",

  // market
  "market/stock.js",
  "market/taxonomy.js",
  "market/sell-walk.js",

  // admin
  "admin/settings-payouts-market.js",

  // orders
  "orders/cart.js",
  "orders/orders-sharing.js",
  "orders/void.js",

  // trust
  "trust/trust-library.js",

  // labs
  "labs/archive-boards.js",

  // admin
  "admin/systems.js",
  "admin/systems-google.js",
  "admin/systems-meta.js",
  "admin/v4.js",
  "admin/admin.js",
  "admin/members.js",

  // posts
  "posts/collabs-showroom.js",
  "posts/collab-answer.js",   // Not this time, and one nudge for an invite left waiting (2026-11-15)

  // messages
  "messages/core.js",
  "messages/groups.js",
  "messages/routes.js",

  // events
  "events/core.js",
  "events/routes.js",
  "events/admin.js",
  "events/cards.js",
  "events/showcase.js",
  "events/pages.js",
  "events/mail.js",
  "events/votemail.js",
  "events/resultmail.js",
  "events/winnercard.js",

  // core
  "core/glitch.js",

  // labs
  "labs/leads.js",

  // posts
  "posts/links.js",

  // core
  "core/live.js",

  // labs
  "labs/places.js",

  // profile
  "profile/card.js",

  // admin
  "admin/pulse-labs.js",

  // posts
  "posts/rank.js",
  "posts/views.js",

  // ui-signals — how people move through the app, as counts (after views: same viewer key)
  "ui-signals/signals.js",
  "ui-signals/visits.js",   // the visit: one sitting, how long, where from (2026-11-15)

  // admin
  "admin/watch.js",
  "admin/weekly.js",

  // auth
  "auth/delete-account.js",

  // mail
  "mail/nudge.js",

  // auth
  "auth/oauth.js",

  // profile
  "profile/profile.js",

  // trust
  "trust/signals-admin.js",
  "trust/globe.js",

  // profile
  "profile/social-meta.js",

  // trust
  "trust/spam.js",

  // auth
  "auth/start.js",

  // instagram
  "instagram/inbox.js",
  "instagram/alongside.js",

  // labs
  "labs/pages.js",

  // knowledge — before the connector (Claude and Grok write to it) and before echo (Echo answers from it)
  "knowledge/knowledge.js",
  "knowledge/office.js",   // the words inside a sheet, a document, a deck (2026-12-23)
  "knowledge/office-old.js",   // .xls .doc .ppt, OpenDocument, RTF (2026-12-23)
  "knowledge/files.js",   // the files kept with an entry (2026-12-22)
  "knowledge/look.js",   // opens any file for the AIs (2026-12-23)
  "knowledge/features.js",

  // connector
  "connector/oauth.js",
  "connector/tools.js",
  "knowledge/shared.js",   // what the linked AIs share: notes and files (2026-12-23); after the connector it adds tools to
  "connector/songs.js",
  "connector/insights-people.js",
  "connector/insights-shop.js",
  "admin/assist.js",   // Chrome's built-in AI and Gemini, for the admin (2026-11-14); after insights-shop for INS_NOT_OURS

  // ui-signals — Echo's eyes for the signals above and the admin pages that had no tool
  "ui-signals/tools.js",

  // shop-feeds
  "shop-feeds/google.js",
  "shop-feeds/meta.js",

  // music
  "music/music.js",
  "music/playlists.js",

  // pages
  "pages/policies.js",

  // echo — the brain first (admins, when ECHO_AI_KEY is set), the matcher after it
  "echo/gemini.js",   // Gemini as a pick in Echo's model picker (2026-11-22); before the brain, which reads GEM_PICK
  "echo/brain.js",
  "echo/hands.js",
  "echo/echo.js",

  // admin
  "admin/report.js",
  "admin/systems-map.js",
  "admin/network.js",
  "admin/find.js",   // the search bar finds anything in the dashboard (2026-11-15)

  // pages
  "pages/seo.js",

  // instagram
  "instagram/story.js",

  // uploads
  "uploads/video.js",
];
