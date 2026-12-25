/* THE FILE TO EDIT FIRST: names, title, and the shared database. */
window.CONFIG = {
  siteName: "The Mattoon Family",
  shortName: "Mattoon", // starts the name of each playlist

  // "color" is for the map and dots. "line" is a deeper shade of it, for charts and pins on white.
  // "id" is used behind the scenes, so leave it alone. Change "name" freely.
  // "admin" can set the sign-in photo for everyone.
  people: [
    { id: "mom",    name: "Mom",    color: "#CEA2FD", line: "#7a45d6" },
    { id: "dad",    name: "Dad",    color: "#FFABCF", line: "#d6478c" },
    { id: "avery",  name: "Avery",  color: "#AECB8F", line: "#2f6420", kid: true, admin: true },
    { id: "ryland", name: "Ryland", color: "#FF964F", line: "#ef7d1a", kid: true },
  ],

  // Shared database. While these are empty, everything saves in this browser only.
  // Both values are meant to be public. Never put a "secret" or "service_role" key here.
  supabaseUrl: "https://cdhqyqexrhmhjybzijbp.supabase.co",
  supabaseKey: "sb_publishable_tEWLQsE-F1cNAwqvqkd-PQ_YINh2Mqx",

  // From the Spotify developer dashboard. This is a public ID, not the client secret.
  spotifyClientId: "79795b29a14b4915955f68e0d7daeb77",

  // From strava.com/settings/api. The client secret goes in Supabase, never here.
  stravaClientId: "312200",
};
