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
  const r = (id, name, cuisine, main, minutes, serves, ingredients, steps, extra) => ({ id, name, cuisine, main, minutes, serves, ingredients, steps, updatedAt: at(6), ...extra });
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
    wants: [{ id: "r1_dad", recipe: "r1", by: "dad" }, { id: "r1_avery", recipe: "r1", by: "avery" }, { id: "r4_ryland", recipe: "r4", by: "ryland" }],
    recipes: [
      r("r1", "Lemon chicken and rice", "Mediterranean", "chicken, rice, lemon", 45, 4, "8 chicken thighs\n1 1/2 cups rice\n2 lemons\n3 cups chicken broth\n4 cloves garlic\n2 tsp dried oregano", "Brown the chicken in a deep pan and set it aside.\nCook the garlic for a minute, then stir in the rice and oregano.\nAdd the broth and the juice of both lemons, and put the chicken back on top.\nCover and simmer until the rice is tender and the thickest piece of chicken reads 165°F.", {}),
      r("r2", "Black bean tacos", "Mexican", "black beans, tortillas, avocado", 20, 4, "2 cans black beans\n8 corn tortillas\n2 avocados\n1 lime\n1 tsp cumin\n1/2 cup crumbled cheese", "Warm the beans with the cumin and a splash of water, mashing a few.\nToast the tortillas in a dry pan.\nFill with beans, avocado, cheese, and a squeeze of lime."),
      r("r3", "Weeknight tomato pasta", "Italian", "pasta, tomatoes, garlic", 25, 4, "1 lb pasta\n1 large can whole tomatoes\n5 cloves garlic\n1/4 cup olive oil\nBasil", "Soften the sliced garlic in the oil over low heat.\nCrush in the tomatoes and simmer for 15 minutes.\nToss with the cooked pasta and torn basil."),
      r("r4", "Ginger beef stir-fry", "Chinese", "beef, broccoli, rice, ginger", 30, 4, "1 lb flank steak, sliced thin\n1 head broccoli\n2 tbsp grated ginger\n3 tbsp soy sauce\n1 tbsp cornstarch\n2 cups rice, cooked", "Toss the beef with the soy sauce, ginger, and cornstarch.\nSear it in a very hot pan and take it out.\nCook the broccoli with a splash of water, then return the beef.\nServe over rice.", {}),
      r("r5", "Chickpea curry", "Indian", "chickpeas, coconut milk, tomatoes, rice", 35, 4, "2 cans chickpeas\n1 can coconut milk\n1 can diced tomatoes\n1 onion\n2 tbsp curry powder\n2 cups rice, cooked", "Cook the chopped onion until golden, then stir in the curry powder.\nAdd the tomatoes, chickpeas, and coconut milk.\nSimmer for 20 minutes and serve over rice."),
      r("r6", "Sheet pan sausage and peppers", "American", "sausage, peppers, potatoes", 45, 4, "6 Italian sausages\n3 bell peppers\n1 lb small potatoes, halved\n1 onion\n3 tbsp olive oil", "Heat the oven to 425°F.\nToss the vegetables with oil and salt on a sheet pan and tuck in the sausages.\nRoast for about 35 minutes, until the potatoes are tender and the sausages read 160°F inside."),
    ],
    trips: [
      { id: "t1", country: "Italy", place: "Rome", lonlat: [12.5, 41.9], who: ["mom", "dad", "avery", "ryland"], date: "Example", notes: "A trip with all four people turns the country gold.", photos: ["images/morning.jpg"], updatedAt: at(8) },
      { id: "t2", country: "Japan", place: "Kyoto", lonlat: [135.77, 35.01], who: ["mom", "dad"], date: "Example", notes: "Trips with only some of you are blue.", photos: [], updatedAt: at(9) },
      { id: "t3", country: "Canada", place: "Banff", lonlat: [-115.57, 51.18], who: ["dad", "ryland"], date: "Example", photos: [], updatedAt: at(10) },
      { id: "t4", country: "Morocco", place: "Fez", lonlat: [-5.0, 34.03], who: ["avery"], date: "Example", photos: [], updatedAt: at(11) },
      { id: "t5", country: "Australia", place: "", who: ["mom", "dad", "avery", "ryland"], date: "Example", photos: [], updatedAt: at(11) },
    ],
    runs,
    listening: CONFIG.people.map((p) => {
      const mine = SONGS.filter((x) => x.person === p.id);
      return { id: p.id, artists: mine.map((x) => x.artist), genres: [...new Set(mine.map((x) => x.vibe))], clock: Object.fromEntries(mine.map((x) => [x.artist, { [x.when]: 4 }])),
        tracks: mine.map((x) => ({ id: x.id, title: x.title, artists: [x.artist], url: "https://open.spotify.com/search/" + encodeURIComponent(x.title + " " + x.artist) })) };
    }),
    wishes: [
      { id: "w1", for: "mom", name: "Example: a cast iron pan", price: "$40", size: "12 inch", top: "yes", updatedAt: at(3) },
      { id: "w2", for: "dad", name: "Example: running socks", price: "$18", size: "Large", top: "", updatedAt: at(5) },
      { id: "w3", for: "avery", name: "Example: a day pack", price: "$90", size: "20 liters, any green", top: "yes", updatedAt: at(7) },
      { id: "w4", for: "ryland", name: "Example: a headlamp", price: "$35", top: "", updatedAt: at(9) },
    ],
  };
};
