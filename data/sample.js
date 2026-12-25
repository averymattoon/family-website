/* Made-up entries so the pages aren't empty. "Clear examples" on the site removes them.
   Delete this file's contents once real data is in. */
window.SAMPLE = function () {
  const DAY = 864e5, ago = (n) => Hub.iso(new Date(Date.now() - n * DAY)), at = (n) => Date.now() - n * DAY;
  const runs = [], rnd = d3.randomLcg(0.42);
  [["dad", 4, 9.4, 0.5], ["ryland", 5.2, 8.1, 0.42], ["avery", 3.6, 9, 0.3], ["mom", 2.8, 10.6, 0.28]].forEach(([p, mi, pc, odds]) => {
    for (let d = 1; d < 360; d++) if (rnd() < odds) {
      const miles = +(mi * (0.6 + rnd()) * (d % 7 === 0 ? 1.8 : 1)).toFixed(2);
      runs.push({ id: `s-${p}-${d}`, person: p, date: ago(d), sport: d % 5 ? "run" : "walk", name: "Example", miles, minutes: miles * (pc + rnd() * 1.4 - 0.7), climb: Math.round(miles * (30 + rnd() * 60)) });
    }
  });
  const s = (id, person, title, artist, vibe, when) => ({ id, person, title, artist, vibe, when });
  const SONGS = [
      s("m1", "mom", "Dreams", "Fleetwood Mac", "golden", "evening"), s("m2", "mom", "Here Comes the Sun", "The Beatles", "sunny", "morning"), s("m3", "mom", "Lovely Day", "Bill Withers", "sunny", "afternoon"), s("m4", "mom", "Landslide", "Fleetwood Mac", "wistful", "late"),
      s("m5", "dad", "Born to Run", "Bruce Springsteen", "open road", "afternoon"), s("m6", "dad", "Into the Mystic", "Van Morrison", "drifting", "late"), s("m7", "dad", "Go Your Own Way", "Fleetwood Mac", "open road", "evening"), s("m8", "dad", "Mr. Blue Sky", "Electric Light Orchestra", "big sky", "morning"),
      s("m9", "avery", "Rainbow", "Kacey Musgraves", "tender", "late"), s("m10", "avery", "Silver Springs", "Fleetwood Mac", "stormy", "evening"), s("m11", "avery", "Good Days", "SZA", "floaty", "morning"), s("m12", "avery", "Cowboy Take Me Away", "The Chicks", "wide open", "afternoon"),
      s("m13", "ryland", "Redbone", "Childish Gambino", "slinky", "late"), s("m14", "ryland", "Electric Feel", "MGMT", "neon", "evening"), s("m15", "ryland", "The Less I Know the Better", "Tame Impala", "hazy", "afternoon"), s("m16", "ryland", "Float On", "Modest Mouse", "easygoing", "morning"),
  ];
  return {
    posts: [
      { id: "p1", by: "avery", date: ago(2), text: "Example update. Tell everyone what you've been up to, and add as many photos as you like.", place: "Somewhere sunny", photos: ["images/blue.jpg"], updatedAt: at(2) },
      { id: "p2", by: "ryland", date: ago(4), text: "Example update with two photos. Click one to see it full size.", place: "", photos: ["images/dusk.jpg", "images/pines.jpg"], updatedAt: at(4) },
      { id: "p3", by: "avery", date: ago(12), text: "One photo and a sentence is plenty.", photos: ["images/morning.jpg"], updatedAt: at(12) },
    ],
    hearts: [{ id: "p1_mom", post: "p1", by: "mom" }, { id: "p1_dad", post: "p1", by: "dad" }, { id: "p2_dad", post: "p2", by: "dad" }],
    comments: [{ id: "c1", post: "p1", by: "mom", text: "This is where comments go!" }],
    birthdays: [
      { id: "b1", name: "Example: Aunt Carol", month: 3, day: 14, year: 1961, notes: "Loves lemon cake", updatedAt: at(3) },
      { id: "b2", name: "Example: Cousin Sam", month: 9, day: 2, updatedAt: at(3) },
    ],
    addresses: [{ id: "a1", name: "Example: The Smith Family", address: "12 Example Street\nAnytown, NY 10000", phone: "", updatedAt: at(3) }],
    trips: [
      { id: "t1", country: "Italy", place: "Rome", who: ["mom", "dad", "avery", "ryland"], date: "Example", notes: "A trip with all four people turns the country gold.", photos: ["images/morning.jpg"], updatedAt: at(8) },
      { id: "t2", country: "Japan", place: "Kyoto", who: ["mom", "dad"], date: "Example", notes: "Trips with only some of you are blue.", photos: [], updatedAt: at(9) },
      { id: "t3", country: "Canada", place: "Banff", who: ["dad", "ryland"], date: "Example", photos: [], updatedAt: at(10) },
      { id: "t4", country: "Morocco", place: "Fez", who: ["avery"], date: "Example", photos: [], updatedAt: at(11) },
      { id: "t5", country: "Australia", place: "", who: ["mom", "dad", "avery", "ryland"], date: "Example", photos: [], updatedAt: at(11) },
    ],
    runs,
    listening: CONFIG.people.map((p) => {
      const mine = SONGS.filter((x) => x.person === p.id);
      return { id: p.id, artists: mine.map((x) => x.artist), clock: Object.fromEntries(mine.map((x) => [x.artist, { [x.when]: 4 }])),
        tracks: mine.map((x) => ({ id: x.id, title: x.title, artists: [x.artist], url: "https://open.spotify.com/search/" + encodeURIComponent(x.title + " " + x.artist) })) };
    }),
  };
};
