/* THE FILE TO EDIT FIRST: names, title, and the shared database. */
window.CONFIG = {
  siteName: "The Mattoon Family",

  // "id" is used behind the scenes, so leave it alone. Change "name" freely.
  people: [
    { id: "mom",    name: "Mom",    color: "#9b4dca", parent: true },
    { id: "dad",    name: "Dad",    color: "#1769aa", parent: true, runner: true },
    { id: "avery",  name: "Avery",  color: "#0d8a5b", kid: true },
    { id: "ryland", name: "Ryland", color: "#c2410c", kid: true, runner: true },
  ],

  // Shared database. While these are empty, everything saves in this browser only.
  // Both values are meant to be public. Never put a "secret" or "service_role" key here.
  supabaseUrl: "https://cdhqyqexrhmhjybzijbp.supabase.co",
  supabaseKey: "sb_publishable_tEWLQsE-F1cNAwqvqkd-PQ_YINh2Mqx",

  // From the Spotify developer dashboard. This is a public ID, not the client secret.
  spotifyClientId: "79795b29a14b4915955f68e0d7daeb77",

  // The password vault locks itself after this many minutes without use.
  vaultLockMinutes: 5,
};
