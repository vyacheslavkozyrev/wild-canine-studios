/* Sample data for the prototype (F-02, revision 2). In the real site this comes from the database. */
window.WCS = {
  email: "info@wildcaninestudios.com",
  area: "On location in Buffalo Grove, IL and nearby suburbs (up to 30 miles)",
  deposit: 20,
  extraPhoto: 10,
  referralRate: 0.10,
  restoreFee: 20,
  services: [
    { id: "holiday", name: "Holiday mini", price: 100, length: "20 minutes", photos: 5, blurb: "A short, festive session on one of our holiday dates." },
    { id: "gotcha", name: "Gotcha Day", price: 175, length: "45 minutes", photos: 10, blurb: "Celebrate the day your dog came home: an adoption anniversary session." },
    { id: "standard", name: "Standard", price: 200, length: "60 minutes", photos: 15, blurb: "Time to explore, play and get the shots you will frame." }
  ],
  holiday: {
    deliveredBy: "December 19, 2026",
    days: [
      { date: "2026-12-05", label: "Sat, Dec 5", slots: ["10:00", "10:20", "10:40", "11:00", "11:20", "11:40"], taken: ["10:00", "10:40", "11:00"] },
      { date: "2026-12-06", label: "Sun, Dec 6", slots: ["10:00", "10:20", "10:40", "11:00", "11:20", "11:40"], taken: ["10:20"] },
      { date: "2026-12-12", label: "Sat, Dec 12", slots: ["10:00", "10:20", "10:40", "11:00", "11:20", "11:40"], taken: [] },
      { date: "2026-12-13", label: "Sun, Dec 13", slots: ["10:00", "10:20", "10:40", "11:00", "11:20", "11:40"], taken: ["11:20", "11:40"] }
    ]
  },
  /* A sample referral code; any other code is "unknown" in the prototype. */
  referralCode: "PAWS-GROOM",
  filters: [
    { id: "dogs", name: "Dogs" },
    { id: "people", name: "Pets with People" },
    { id: "holiday", name: "Holiday" },
    { id: "gotcha", name: "Gotcha Day" }
  ],
  /* Real photos only (idea decision 35). Every photo is a dog portrait; no real photos yet for the other filters. */
  photos: {
    1: "A small white curly-haired dog stands in autumn leaves, head tilted",
    2: "A fluffy white dog lies stretched out on fallen leaves",
    3: "A fluffy white dog lies in the leaves, looking at the camera",
    4: "A fluffy white dog lies in the leaves with its tongue out",
    5: "A small white curly-haired dog looks to the side on a forest path",
    6: "A tiny dog in a pink sweater stands on a tree stump in the woods",
    7: "A small tan dog with big ears wears a red and pink sweater",
    8: "A slim brindle dog stands in the woods with a pink collar",
    9: "A husky lies in red-brown leaves, looking to the side",
    10: "A husky lies in the grass at the edge of the woods",
    11: "A white dog with brown ears sits and looks up, wearing a purple collar",
    12: "A brown shepherd mix sits in the forest",
    13: "A white dog in a patterned sweater stands on a woodland path",
    14: "A scruffy grey-brown dog stands on green grass",
    15: "A tan dog with a teal collar sits and smiles on a forest trail",
    16: "A white bulldog sits in the woods with its tongue out",
    17: "A white dog in a patterned sweater sits among fallen leaves",
    18: "A white bulldog sits facing the camera, mouth open in a grin",
    19: "A tan dog in a blue bandana smiles in warm evening light",
    20: "A white dog sits in the forest, looking up",
    21: "A white dog in a red and white sweater howls in the leaves",
    22: "A dog in a blue harness lifts a paw in autumn light",
    23: "A puppy in a bee costume with antennae sits in the leaves",
    24: "A puppy in a bee costume looks up and to the side",
    25: "A puppy in a bee costume sits on a forest path",
    26: "A young husky with a yellow scarf sits in the woods",
    27: "A young husky with a yellow scarf looks up",
    28: "A young husky with a yellow scarf smiles at the camera"
  },
  best: [9, 19, 26, 15, 6, 23],
  /* The sample client gallery: three dogs of one family, Holiday mini, published December 12, 2026. */
  session: {
    names: "Maple, Juniper & Snow",
    date: "December 6, 2026",
    service: "holiday",
    photos: [23, 24, 25, 26, 27, 28, 2, 3, 4],
    password: "MAPLE-2026",
    published: "December 12, 2026",
    closes: "February 10, 2027",
    deletedAfter: "December 12, 2027"
  },
  /* A sample approved booking (a different client), reached from the approval email. */
  booking: {
    pets: "Biscuit",
    client: "Dana",
    service: "gotcha",
    date: "Saturday, December 19, 2026",
    time: "3:00 PM",
    location: "Lake Cook Park, Buffalo Grove, IL",
    release: "Portfolio only"
  }
};
window.WCS.photo = n => "photos/dog-" + String(n).padStart(2, "0") + ".jpg";
window.WCS.alt = n => window.WCS.photos[n] || "Dog portrait";
