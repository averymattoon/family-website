/* THE FILE TO EDIT FIRST: names, title, and the shared database. */
window.CONFIG = {
  siteName: "The Mattoon Family",
  shortName: "Mattoon", // starts the name of each playlist

  // "color" is for the map and dots. "line" is a deeper shade of it, for charts and pins on white.
  // "id" is used behind the scenes, so leave it alone. Change "name" freely.
  // The colors here are where everyone starts; each person can pick another on the site.
  // "admin" can set the sign-in photo for everyone.
  people: [
    { id: "mom",    name: "Mom",    color: "#CEA2FD", line: "#7a45d6" },
    { id: "dad",    name: "Dad",    color: "#FFABCF", line: "#d6478c" },
    { id: "avery",  name: "Avery",  color: "#AECB8F", line: "#2f6420", kid: true, admin: true },
    { id: "ryland", name: "Ryland", color: "#FF964F", line: "#ef7d1a", kid: true },
  ],

  // The colors people can choose from. All are easy to tell apart from each other, from the
  // map's gold and blue, and from the gray of places nobody has been.
  colors: [
    { id: "lavender",   name: "Lavender",   color: "#CEA2FD", line: "#7a45d6" },
    { id: "pink",       name: "Pink",       color: "#FFABCF", line: "#d6478c" },
    { id: "sage",       name: "Sage",       color: "#AECB8F", line: "#2f6420" },
    { id: "tangerine",  name: "Tangerine",  color: "#FF964F", line: "#ef7d1a" },
    { id: "coral",      name: "Coral",      color: "#EE8179", line: "#c23b3b" },
    { id: "clay",       name: "Clay",       color: "#D4AE9F", line: "#945b45" },
    { id: "moss",       name: "Moss",       color: "#A6A442", line: "#72700d" },
    { id: "teal",       name: "Teal",       color: "#1EB39E", line: "#067d6e" },
    { id: "lagoon",     name: "Lagoon",     color: "#15B6DF", line: "#0081a8" },
    { id: "cornflower", name: "Cornflower", color: "#7299EC", line: "#3362d4" },
    { id: "orchid",     name: "Orchid",     color: "#B682D5", line: "#8e42b6" },
    { id: "rosewood",   name: "Rosewood",   color: "#C08999", line: "#9d4f69" },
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
