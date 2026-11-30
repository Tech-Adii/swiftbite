import { hashPassword } from "./auth";
import type { SqliteDb } from "./db";
import type { ModifierGroup } from "./types";

const PORTION_HALF_FULL: ModifierGroup = {
  id: "portion",
  title: "Portion Size",
  required: true,
  minSelect: 1,
  maxSelect: 1,
  options: [
    { id: "reg", name: "Regular (Serves 1)", pricePaise: 0 },
    { id: "jumbo", name: "Jumbo Handi (Serves 2)", pricePaise: 14000 },
  ],
};

const SPICE_GROUP: ModifierGroup = {
  id: "spice",
  title: "Spice Preference",
  required: true,
  minSelect: 1,
  maxSelect: 1,
  options: [
    { id: "mild", name: "Mild & Aromatic", pricePaise: 0 },
    { id: "medium", name: "Classic Medium", pricePaise: 0 },
    { id: "fiery", name: "Extra Fiery", pricePaise: 0 },
  ],
};

const INDIAN_ADDONS: ModifierGroup = {
  id: "addons",
  title: "Sides & Extras",
  required: false,
  minSelect: 0,
  maxSelect: 3,
  options: [
    { id: "raita", name: "Burani Mint Raita", pricePaise: 4500, dietaryTag: "veg" },
    { id: "naan", name: "Garlic Butter Naan", pricePaise: 5500, dietaryTag: "veg" },
    { id: "gulab", name: "Warm Gulab Jamun (2 pcs)", pricePaise: 7500, dietaryTag: "veg" },
  ],
};

const BURGER_ADDONS: ModifierGroup = {
  id: "burger_addons",
  title: "Build Your Meal",
  required: false,
  minSelect: 0,
  maxSelect: 3,
  options: [
    { id: "cheddar", name: "Extra Aged Cheddar Slice", pricePaise: 4000, dietaryTag: "veg" },
    { id: "truffle_fries", name: "Peri-Peri Masala Fries", pricePaise: 9900, dietaryTag: "veg" },
    { id: "cold_brew", name: "Iced Salted Caramel Shake", pricePaise: 12900, dietaryTag: "veg" },
  ],
};

const PIZZA_SIZE: ModifierGroup = {
  id: "pizza_size",
  title: "Choose Crust & Size",
  required: true,
  minSelect: 1,
  maxSelect: 1,
  options: [
    { id: "med_10", name: 'Medium 10" Sourdough', pricePaise: 0 },
    { id: "lrg_12", name: 'Large 12" Sourdough', pricePaise: 15000 },
    { id: "stuffed", name: 'Medium 10" Cheese Burst', pricePaise: 11000 },
  ],
};

const PIZZA_TOPPINGS: ModifierGroup = {
  id: "pizza_toppings",
  title: "Artisan Toppings",
  required: false,
  minSelect: 0,
  maxSelect: 4,
  options: [
    { id: "burrata", name: "Fresh Creamy Burrata", pricePaise: 12500, dietaryTag: "veg" },
    { id: "jalapeno", name: "Pickled Jalapenos & Olives", pricePaise: 4500, dietaryTag: "veg" },
    { id: "chili_honey", name: "Hot Chili Honey Drizzle", pricePaise: 3500, dietaryTag: "veg" },
  ],
};

export function seedDatabaseIfEmpty(db: SqliteDb) {
  const row = db.prepare("SELECT COUNT(*) AS cnt FROM users").get();
  if (row && Number(row.cnt) > 0) return;

  const now = new Date();
  const isoNow = now.toISOString();
  const minsAgo = (m: number) => new Date(now.getTime() - m * 60_000).toISOString();
  const daysFromNow = (d: number) => new Date(now.getTime() + d * 86_400_000).toISOString();

  const demoPasswordHash = hashPassword("swiftbite123");

  const insertUser = db.prepare(`
    INSERT INTO users (id, name, email, phone, password_hash, role, wallet_balance_paise, loyalty_points, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertUser.run("usr_cust_aarav", "Aarav Sharma", "aarav@swiftbite.in", "+91 98450 11223", demoPasswordHash, "customer", 85000, 340, minsAgo(5000));
  insertUser.run("usr_cust_priya", "Priya Nair", "priya@swiftbite.in", "+91 98450 44556", demoPasswordHash, "customer", 50000, 120, minsAgo(4800));
  insertUser.run("usr_owner_spice", "Vikram Malhotra", "spice@swiftbite.in", "+91 99001 77889", demoPasswordHash, "restaurant_owner", 120000, 0, minsAgo(10000));
  insertUser.run("usr_owner_burger", "Kabir Mehta", "burger@swiftbite.in", "+91 99002 33445", demoPasswordHash, "restaurant_owner", 95000, 0, minsAgo(9000));
  insertUser.run("usr_admin", "Ananya Rao", "admin@swiftbite.in", "+91 98000 00001", demoPasswordHash, "admin", 0, 0, minsAgo(20000));

  const insertAddress = db.prepare(`
    INSERT INTO addresses (id, user_id, label, recipient_name, phone, line1, line2, landmark, city, pincode, lat, lng, is_default, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertAddress.run("addr_aarav_home", "usr_cust_aarav", "Home", "Aarav Sharma", "+91 98450 11223", "402, Skylark Terraces, 100 Feet Road", "HAL 2nd Stage, Indiranagar", "Near CMH Metro Gate 2", "Bengaluru", "560038", 12.9784, 77.6408, 1, minsAgo(3000));
  insertAddress.run("addr_aarav_work", "usr_cust_aarav", "Work", "Aarav Sharma", "+91 98450 11223", "Tower B, 7th Floor, Prestige Tech Park", "Koramangala 4th Block", "Opposite Sony Signal", "Bengaluru", "560034", 12.9352, 77.6245, 0, minsAgo(2500));
  insertAddress.run("addr_priya_home", "usr_cust_priya", "Home", "Priya Nair", "+91 98450 44556", "18, Palm Grove Lane, Sector 2", "HSR Layout", "Near BDA Complex", "Bengaluru", "560102", 12.9121, 77.6446, 1, minsAgo(2000));

  const insertRestaurant = db.prepare(`
    INSERT INTO restaurants (
      id, owner_id, slug, name, description, cuisines_json, cover_image, area, city, address,
      lat, lng, rating, review_count, avg_delivery_mins, delivery_fee_paise, min_order_paise,
      cost_for_two_paise, is_pure_veg, is_open, status, commission_bps, offer_banner, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const restaurants = [
    [
      "rest_spice", "usr_owner_spice", "spice-route-kitchen", "Spice Route Kitchen",
      "Slow-cooked Hyderabadi dum biryanis, smoky charcoal kebabs, and hand-churned copper handi curries.",
      JSON.stringify(["Biryani", "North Indian", "Mughlai", "Kebabs"]),
      "/images/rest-spice-route.jpg", "Indiranagar", "Bengaluru", "712, 12th Main Road, Indiranagar",
      12.9718, 77.6412, 4.7, 1284, 28, 3500, 14900, 75000, 0, 1, "approved", 1800, "50% OFF up to ₹120 | Use SWIFT50",
    ],
    [
      "rest_burger", "usr_owner_burger", "bombay-smash-burgers", "Bombay Smash Burgers",
      "Crispy-edged double smash patties on house-baked potato brioche with truffle masala fries.",
      JSON.stringify(["Burgers", "American", "Fast Food", "Shakes"]),
      "/images/rest-bombay-burger.jpg", "Koramangala", "Bengaluru", "80 Feet Road, Koramangala 4th Block",
      12.9344, 77.6281, 4.6, 940, 22, 2900, 14900, 60000, 0, 1, "approved", 1800, "Flat ₹100 OFF | Use WELCOME100",
    ],
    [
      "rest_napoli", "usr_owner_burger", "napoli-firewood-pizza", "Napoli Firewood Pizza",
      "48-hour fermented Neapolitan sourdough blistered at 480°C with San Marzano tomatoes & creamy burrata.",
      JSON.stringify(["Pizza", "Italian", "Pasta"]),
      "/images/rest-napoli-pizza.jpg", "Indiranagar", "Bengaluru", "100 Feet Road, Near Domlur Flyover",
      12.9665, 77.6382, 4.8, 1612, 32, 4000, 19900, 85000, 0, 1, "approved", 1700, "Free Delivery above ₹499",
    ],
    [
      "rest_sattvik", "usr_owner_spice", "sattvik-pure-veg-tiffin", "Sattvik Pure Veg Tiffin",
      "Crisp ghee-roasted Bengaluru dosas, cloud-soft mallige idlis, filter kaapi, and wholesome South Indian thalis.",
      JSON.stringify(["South Indian", "Pure Veg", "Breakfast", "Thali"]),
      "/images/rest-sattvik-tiffin.jpg", "Jayanagar", "Bengaluru", "4th Block Shopping Complex, Jayanagar",
      12.9298, 77.5833, 4.9, 2410, 20, 2000, 9900, 35000, 1, 1, "approved", 1500, "20% OFF Pure Veg | Use PUREVEG20",
    ],
    [
      "rest_umami", "usr_owner_burger", "umami-wok-dimsum", "Umami Wok & Dimsum",
      "Hand-pulled chili oil noodles, slow-simmered miso ramen bowls, and pillowy steamed bao buns.",
      JSON.stringify(["Asian", "Ramen", "Chinese", "Dimsum"]),
      "/images/rest-umami-wok.jpg", "MG Road", "Bengaluru", "Church Street, Shanthala Nagar",
      12.9752, 77.6046, 4.5, 718, 29, 3900, 19900, 80000, 0, 1, "approved", 1900, "₹200 OFF on ₹699+ | FEAST200",
    ],
    [
      "rest_green", "usr_owner_burger", "greenbowl-protein-co", "GreenBowl Protein Co.",
      "Macro-counted charred paneer & quinoa protein bowls, Hass avocado salads, and cold-pressed smoothies.",
      JSON.stringify(["Healthy", "Salads", "Protein Bowls", "Pure Veg"]),
      "/images/rest-greenbowl.jpg", "Indiranagar", "Bengaluru", "1st Stage, Indiranagar",
      12.9802, 77.6341, 4.6, 522, 23, 2500, 14900, 65000, 1, 1, "approved", 1600, "20% OFF Pure Veg | PUREVEG20",
    ],
    [
      "rest_dessert", "usr_owner_burger", "banjara-dessert-house", "Banjara Dessert House",
      "Viral pistachio kunafa bars, molten Belgian dark chocolate brownies, and small-batch artisanal gelato.",
      JSON.stringify(["Desserts", "Ice Cream", "Bakery"]),
      "/images/rest-banjara-dessert.jpg", "Koramangala", "Bengaluru", "6th Block, Koramangala",
      12.9389, 77.6212, 4.8, 1105, 19, 2500, 12900, 45000, 1, 1, "approved", 1800, "Late Night Sweet Cravings",
    ],
    [
      "rest_coastal", "usr_owner_spice", "royal-coastal-curry", "Royal Coastal Curry",
      "Malabar prawn moilee, flaky Kerala parotta, Mangalorean ghee roast, and coastal spice bowls.",
      JSON.stringify(["Coastal", "Seafood", "South Indian"]),
      "/images/rest-coastal-curry.jpg", "HSR Layout", "Bengaluru", "27th Main Road, HSR Layout",
      12.9141, 77.6388, 4.7, 84, 31, 3500, 19900, 75000, 0, 1, "pending", 1800, "New Partner Opening Soon",
    ],
  ] as const;

  for (const r of restaurants) {
    insertRestaurant.run(...r, minsAgo(15000));
  }

  const insertCat = db.prepare(`INSERT INTO menu_categories (id, restaurant_id, name, sort_order) VALUES (?, ?, ?, ?)`);
  const insertItem = db.prepare(`
    INSERT INTO menu_items (
      id, restaurant_id, category_id, name, description, price_paise, image_url,
      dietary_tag, spice_level, is_bestseller, is_available, prep_mins, calories, modifier_groups_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const categories: Array<[string, string, string, number]> = [
    ["cat_spice_biryani", "rest_spice", "Dum Biryanis", 1],
    ["cat_spice_kebabs", "rest_spice", "Tandoor & Curries", 2],
    ["cat_spice_drinks", "rest_spice", "Beverages & Desserts", 3],
    ["cat_burger_mains", "rest_burger", "Smash Burgers", 1],
    ["cat_burger_sides", "rest_burger", "Loaded Fries & Shakes", 2],
    ["cat_napoli_pizzas", "rest_napoli", "Wood-Fired Pizzas", 1],
    ["cat_napoli_pasta", "rest_napoli", "Artisan Pastas & Sides", 2],
    ["cat_sattvik_dosa", "rest_sattvik", "Crispy Ghee Dosas", 1],
    ["cat_sattvik_tiffin", "rest_sattvik", "Idli, Thali & Kaapi", 2],
    ["cat_umami_ramen", "rest_umami", "Ramen & Wok Noodles", 1],
    ["cat_umami_bao", "rest_umami", "Steamed Bao & Dimsum", 2],
    ["cat_green_bowls", "rest_green", "High-Protein Bowls", 1],
    ["cat_green_drinks", "rest_green", "Smoothies & Boosters", 2],
    ["cat_dessert_kunafa", "rest_dessert", "Kunafa & Brownies", 1],
    ["cat_dessert_gelato", "rest_dessert", "Artisanal Gelato", 2],
    ["cat_coastal_mains", "rest_coastal", "Malabar Specials", 1],
  ];
  for (const c of categories) insertCat.run(...c);

  const items: Array<[string, string, string, string, string, number, string, string, number, number, number, number, number, ModifierGroup[]]> = [
    // Spice Route Kitchen
    ["item_sp_1", "rest_spice", "cat_spice_biryani", "Hyderabadi Subz Dum Biryani", "Saffron-infused basmati layered with spiced paneer, jackfruit, caramelized onions, and mint raita.", 29900, "/images/rest-spice-route.jpg", "veg", 2, 1, 1, 18, 620, [PORTION_HALF_FULL, SPICE_GROUP, INDIAN_ADDONS]],
    ["item_sp_2", "rest_spice", "cat_spice_biryani", "Nizami Chicken Dum Biryani", "24-hour marinated tender chicken sealed in flaky dough with aged basmati and saffron.", 34900, "/images/rest-spice-route.jpg", "non_veg", 2, 1, 1, 20, 740, [PORTION_HALF_FULL, SPICE_GROUP, INDIAN_ADDONS]],
    ["item_sp_3", "rest_spice", "cat_spice_biryani", "Awadhi Mutton Ghost Biryani", "Melt-in-mouth spiced goat shoulder slow-cooked over charcoal embers with kewra essence.", 43900, "/images/rest-spice-route.jpg", "non_veg", 2, 0, 1, 24, 810, [PORTION_HALF_FULL, SPICE_GROUP, INDIAN_ADDONS]],
    ["item_sp_4", "rest_spice", "cat_spice_kebabs", "Charred Malai Paneer Tikka", "Cottage cheese cubes marinated in hung curd, saffron, and charred over live coal.", 27900, "/images/dish-paneer-tikka.jpg", "veg", 1, 1, 1, 15, 480, [SPICE_GROUP, INDIAN_ADDONS]],
    ["item_sp_5", "rest_spice", "cat_spice_kebabs", "Old Delhi Butter Chicken", "Smoky tandoori chicken simmered in velvety San Marzano & fenugreek makhani gravy.", 36900, "/images/rest-spice-route.jpg", "non_veg", 1, 1, 1, 18, 690, [SPICE_GROUP, INDIAN_ADDONS]],
    ["item_sp_6", "rest_spice", "cat_spice_drinks", "Kesar Mango Lassi", "Hand-churned probiotic yogurt blended with Alphonso mango pulp and saffron strands.", 11900, "/images/rest-banjara-dessert.jpg", "veg", 0, 0, 1, 5, 240, []],

    // Bombay Smash Burgers
    ["item_bg_1", "rest_burger", "cat_burger_mains", "The Bombay Double Smash", "Two seared patties with double sharp cheddar, caramelized onions, house secret sauce & brioche.", 32900, "/images/rest-bombay-burger.jpg", "non_veg", 1, 1, 1, 14, 720, [SPICE_GROUP, BURGER_ADDONS]],
    ["item_bg_2", "rest_burger", "cat_burger_mains", "Crispy Truffle Paneer Crunch", "Panko-crusted herb paneer slab with smoky chipotle slaw, cheddar, and pickled jalapenos.", 26900, "/images/rest-bombay-burger.jpg", "veg", 2, 1, 1, 14, 610, [SPICE_GROUP, BURGER_ADDONS]],
    ["item_bg_3", "rest_burger", "cat_burger_mains", "Nashville Hot Chicken Smash", "Crispy buttermilk fried chicken glazed in fiery chili oil with cool dill pickles.", 29900, "/images/rest-bombay-burger.jpg", "non_veg", 3, 0, 1, 15, 680, [SPICE_GROUP, BURGER_ADDONS]],
    ["item_bg_4", "rest_burger", "cat_burger_sides", "Truffle Parmesan Loaded Fries", "Golden skin-on fries tossed in white truffle oil, aged parmesan & garlic aioli.", 16900, "/images/rest-bombay-burger.jpg", "veg", 0, 1, 1, 10, 440, []],
    ["item_bg_5", "rest_burger", "cat_burger_sides", "Belgian Dark Choco Thickshake", "Rich 70% dark chocolate spun with creamy vanilla bean gelato.", 17900, "/images/rest-banjara-dessert.jpg", "veg", 0, 0, 1, 6, 390, []],

    // Napoli Firewood Pizza
    ["item_np_1", "rest_napoli", "cat_napoli_pizzas", "Burrata Margherita Classica", "San Marzano DOP crushed tomatoes, fresh creamy burrata ball, basil & extra virgin olive oil.", 39900, "/images/rest-napoli-pizza.jpg", "veg", 0, 1, 1, 18, 740, [PIZZA_SIZE, PIZZA_TOPPINGS]],
    ["item_np_2", "rest_napoli", "cat_napoli_pizzas", "Hot Honey Pepperoni Diavola", "Crispy cupped pepperoni, fior di latte mozzarella, chili flakes & wildflower hot honey.", 47900, "/images/rest-napoli-pizza.jpg", "non_veg", 2, 1, 1, 18, 860, [PIZZA_SIZE, PIZZA_TOPPINGS]],
    ["item_np_3", "rest_napoli", "cat_napoli_pizzas", "Truffle Wild Mushroom Bianca", "Roasted shiitake & button mushrooms, garlic ricotta cream, thyme & aged parmesan.", 42900, "/images/rest-napoli-pizza.jpg", "veg", 0, 0, 1, 18, 720, [PIZZA_SIZE, PIZZA_TOPPINGS]],
    ["item_np_4", "rest_napoli", "cat_napoli_pasta", "Penne Alla Vodka Arrabbiata", "Slow-simmered spicy tomato cream sauce with fresh basil and garlic sourdough knots.", 34900, "/images/rest-napoli-pizza.jpg", "veg", 2, 0, 1, 15, 640, [SPICE_GROUP]],

    // Sattvik Pure Veg Tiffin
    ["item_sv_1", "rest_sattvik", "cat_sattvik_dosa", "Benne Ghee Podi Masala Dosa", "Crisp golden butter-roasted dosa coated in spiced gun-powder podi & potato palya.", 15900, "/images/rest-sattvik-tiffin.jpg", "veg", 1, 1, 1, 10, 410, [SPICE_GROUP]],
    ["item_sv_2", "rest_sattvik", "cat_sattvik_dosa", "Mysore Open Butter Masala Dosa", "Fiery red garlic chutney spread inside an ultra-crisp fermented rice crepe.", 16900, "/images/rest-sattvik-tiffin.jpg", "veg", 2, 1, 1, 10, 440, [SPICE_GROUP]],
    ["item_sv_3", "rest_sattvik", "cat_sattvik_tiffin", "Thatte Idli & Vada Combo", "Two cloud-soft plate idlis with crispy medu vada, aromatic sambar & 3 chutneys.", 13900, "/images/rest-sattvik-tiffin.jpg", "vegan", 1, 1, 1, 8, 360, []],
    ["item_sv_4", "rest_sattvik", "cat_sattvik_tiffin", "Grand South Indian Banana Leaf Thali", "Seasonal poriyal, rasam, sambar, avial, poori, curd rice, papadam & warm payasam.", 26900, "/images/rest-sattvik-tiffin.jpg", "veg", 1, 0, 1, 14, 790, []],
    ["item_sv_5", "rest_sattvik", "cat_sattvik_tiffin", "Kumbakonam Brass Filter Kaapi", "Rich Chikmagalur arabica decoction frothed with farm milk in traditional brass tumbler.", 6900, "/images/rest-sattvik-tiffin.jpg", "veg", 0, 1, 1, 4, 110, []],

    // Umami Wok & Dimsum
    ["item_um_1", "rest_umami", "cat_umami_ramen", "Sichuan Chili Oil Dan Dan Noodles", "Hand-pulled wheat noodles in toasted sesame peanut tare, bok choy & aromatic chili crisp.", 31900, "/images/rest-umami-wok.jpg", "vegan", 3, 1, 1, 15, 580, [SPICE_GROUP]],
    ["item_um_2", "rest_umami", "cat_umami_ramen", "Roasted Garlic Chicken Tonkotsu Ramen", "12-hour creamy broth, charred chicken chashu, ajitama soft-boiled egg, nori & corn.", 41900, "/images/rest-umami-wok.jpg", "non_veg", 1, 1, 1, 18, 690, [SPICE_GROUP]],
    ["item_um_3", "rest_umami", "cat_umami_bao", "Gochujang Crispy Tofu Bao (2 pcs)", "Fluffy steamed lotus bao stuffed with glazed crispy tofu, pickled cucumber & toasted sesame.", 24900, "/images/rest-umami-wok.jpg", "vegan", 2, 1, 1, 12, 420, [SPICE_GROUP]],
    ["item_um_4", "rest_umami", "cat_umami_bao", "Truffle Edamame Crystal Dumplings (6 pcs)", "Translucent dimsum parcels filled with crushed edamame, water chestnut & truffle oil.", 28900, "/images/rest-umami-wok.jpg", "veg", 0, 0, 1, 14, 340, []],

    // GreenBowl Protein Co.
    ["item_gb_1", "rest_green", "cat_green_bowls", "Peri-Peri Paneer Quinoa Power Bowl", "42g protein bowl with charred paneer, Hass avocado, roasted chickpeas & lemon tahini.", 33900, "/images/rest-greenbowl.jpg", "veg", 1, 1, 1, 12, 510, [SPICE_GROUP]],
    ["item_gb_2", "rest_green", "cat_green_bowls", "Mediterranean Falafel Harvest Salad", "Herb-baked falafel, hummus, tri-color quinoa, cherry tomatoes, feta & sumac vinaigrette.", 29900, "/images/rest-greenbowl.jpg", "veg", 0, 1, 1, 10, 460, []],
    ["item_gb_3", "rest_green", "cat_green_bowls", "Vegan Edamame Teriyaki Buddha Bowl", "Steamed edamame, crispy tempeh, sesame broccoli, purple cabbage & brown rice.", 31900, "/images/rest-greenbowl.jpg", "vegan", 1, 0, 1, 12, 480, []],
    ["item_gb_4", "rest_green", "cat_green_drinks", "Matcha Almond Whey Smoothie", "Ceremonial Japanese matcha blended with dates, almond butter & 24g plant protein.", 19900, "/images/rest-greenbowl.jpg", "vegan", 0, 0, 1, 5, 290, []],

    // Banjara Dessert House
    ["item_ds_1", "rest_dessert", "cat_dessert_kunafa", "Viral Dubai Pistachio Kunafa Brownie", "Warm Belgian dark chocolate fudge brownie topped with crispy kataifi & roasted pistachio cream.", 28900, "/images/rest-banjara-dessert.jpg", "veg", 0, 1, 1, 10, 540, []],
    ["item_ds_2", "rest_dessert", "cat_dessert_kunafa", "Molten Salted Caramel Lava Cake", "Gooey dark chocolate cake with flowing sea-salt caramel center & vanilla gelato.", 22900, "/images/rest-banjara-dessert.jpg", "veg", 0, 1, 1, 10, 470, []],
    ["item_ds_3", "rest_dessert", "cat_dessert_gelato", "Madagascar Vanilla & Biscoff Tub (500ml)", "Slow-churned artisanal gelato layered with Lotus Biscoff cookie butter swirl.", 34900, "/images/rest-banjara-dessert.jpg", "veg", 0, 0, 1, 5, 620, []],

    // Royal Coastal Curry (Pending Partner)
    ["item_cs_1", "rest_coastal", "cat_coastal_mains", "Malabar Prawn Moilee & Parotta", "Fresh tiger prawns simmered in mild coconut milk, curry leaves & 2 flaky Malabar parottas.", 42900, "/images/rest-coastal-curry.jpg", "non_veg", 1, 1, 1, 18, 660, [SPICE_GROUP]],
    ["item_cs_2", "rest_coastal", "cat_coastal_mains", "Mangalorean Paneer Ghee Roast", "Fiery Kundapur chili-tamarind roasted paneer finished in clarified butter with neer dosa.", 32900, "/images/rest-coastal-curry.jpg", "veg", 3, 1, 1, 16, 590, [SPICE_GROUP]],
  ];

  for (const item of items) {
    const [id, restId, catId, name, desc, price, img, tag, spice, best, avail, prep, cal, mods] = item;
    insertItem.run(id, restId, catId, name, desc, price, img, tag, spice, best, avail, prep, cal, JSON.stringify(mods));
  }

  const insertPromo = db.prepare(`
    INSERT INTO promo_codes (
      id, code, title, description, discount_type, discount_value, max_discount_paise,
      min_order_paise, restaurant_id, pure_veg_only, usage_limit, used_count, is_active, expires_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertPromo.run("prm_swift50", "SWIFT50", "50% OFF up to ₹120", "Valid on orders above ₹199 across all restaurants.", "percent", 50, 12000, 19900, null, 0, 5000, 142, 1, daysFromNow(90));
  insertPromo.run("prm_feast200", "FEAST200", "Flat ₹200 OFF", "Great for group feasts & family meals above ₹699.", "flat", 20000, 20000, 69900, null, 0, 2000, 67, 1, daysFromNow(90));
  insertPromo.run("prm_freedel", "FREEDEL", "Zero Delivery Fee", "Waives full delivery fee on orders above ₹149.", "flat", 0, 0, 14900, null, 0, 10000, 310, 1, daysFromNow(90));
  insertPromo.run("prm_welcome", "WELCOME100", "Flat ₹100 OFF", "Instant ₹100 off on orders above ₹299.", "flat", 10000, 10000, 29900, null, 0, 3000, 88, 1, daysFromNow(90));
  insertPromo.run("prm_pureveg", "PUREVEG20", "20% OFF Pure Veg", "20% savings up to ₹100 on Pure Veg kitchens above ₹149.", "percent", 20, 10000, 14900, null, 1, 3000, 54, 1, daysFromNow(90));

  // Pre-seed 1 live active order + 2 delivered historical orders for Aarav
  const insertOrder = db.prepare(`
    INSERT INTO orders (
      id, order_number, user_id, restaurant_id, group_cart_id, status, payment_method, payment_status,
      razorpay_order_id, razorpay_payment_id, razorpay_signature, subtotal_paise, discount_paise,
      delivery_fee_paise, platform_fee_paise, gst_paise, tip_paise, wallet_used_paise, total_paise,
      promo_code, delivery_address_json, delivery_instructions, scheduled_for, delivery_otp,
      rider_name, rider_phone, rider_vehicle, rider_lat, rider_lng, estimated_delivery_at, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const aaravHomeJson = JSON.stringify({
    id: "addr_aarav_home",
    label: "Home",
    recipientName: "Aarav Sharma",
    phone: "+91 98450 11223",
    line1: "402, Skylark Terraces, 100 Feet Road",
    line2: "HAL 2nd Stage, Indiranagar",
    landmark: "Near CMH Metro Gate 2",
    city: "Bengaluru",
    pincode: "560038",
    lat: 12.9784,
    lng: 77.6408,
  });

  // Live preparing order
  insertOrder.run(
    "ord_demo_live", "SB-2041", "usr_cust_aarav", "rest_spice", null,
    "preparing", "razorpay", "paid",
    "order_test_demo2041", "pay_test_demo2041", "verified_seed_sig",
    62800, 12000, 0, 900, 2540, 3000, 0, 57240,
    "SWIFT50", aaravHomeJson, "Ring doorbell once, please avoid spicy chili oil.", null, "4829",
    "Karthik Gowda", "+91 97410 88221", "Ather 450X • KA-03-EV-8842",
    12.9735, 77.6410, new Date(now.getTime() + 18 * 60_000).toISOString(),
    minsAgo(11), minsAgo(4)
  );

  // Delivered historical orders
  insertOrder.run(
    "ord_hist_1", "SB-1988", "usr_cust_aarav", "rest_burger", null,
    "delivered", "razorpay", "paid",
    "order_test_hist1988", "pay_test_hist1988", "verified_seed_sig",
    49800, 10000, 2900, 900, 1990, 2000, 0, 47590,
    "WELCOME100", aaravHomeJson, "Leave with security guard if unavailable.", null, "7310",
    "Ramesh Kumar", "+91 97410 44110", "TVS iQube • KA-01-EV-2219",
    12.9784, 77.6408, minsAgo(1400), minsAgo(1440), minsAgo(1405)
  );

  insertOrder.run(
    "ord_hist_2", "SB-1952", "usr_cust_aarav", "rest_sattvik", null,
    "delivered", "wallet", "paid",
    null, null, null,
    36700, 7340, 2000, 900, 1468, 0, 33728, 0,
    "PUREVEG20", aaravHomeJson, "Extra sambar if possible!", null, "9014",
    "Suresh Babu", "+91 97410 55992", "Honda Activa • KA-05-HG-3301",
    12.9784, 77.6408, minsAgo(4200), minsAgo(4230), minsAgo(4205)
  );

  const insertOrderItem = db.prepare(`
    INSERT INTO order_items (id, order_id, menu_item_id, item_name, dietary_tag, quantity, unit_price_paise, selected_modifiers_json, total_paise, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertOrderItem.run("oi_1", "ord_demo_live", "item_sp_2", "Nizami Chicken Dum Biryani", "non_veg", 1, 34900, JSON.stringify([{ groupId: "spice", groupTitle: "Spice Preference", optionId: "medium", optionName: "Classic Medium", pricePaise: 0 }]), 34900, "");
  insertOrderItem.run("oi_2", "ord_demo_live", "item_sp_4", "Charred Malai Paneer Tikka", "veg", 1, 27900, JSON.stringify([]), 27900, "");
  insertOrderItem.run("oi_3", "ord_hist_1", "item_bg_1", "The Bombay Double Smash", "non_veg", 1, 32900, JSON.stringify([]), 32900, "");
  insertOrderItem.run("oi_4", "ord_hist_1", "item_bg_4", "Truffle Parmesan Loaded Fries", "veg", 1, 16900, JSON.stringify([]), 16900, "");
  insertOrderItem.run("oi_5", "ord_hist_2", "item_sv_1", "Benne Ghee Podi Masala Dosa", "veg", 2, 15900, JSON.stringify([]), 31800, "");
  insertOrderItem.run("oi_6", "ord_hist_2", "item_sv_5", "Kumbakonam Brass Filter Kaapi", "veg", 1, 4900, JSON.stringify([]), 4900, "");

  const insertEvent = db.prepare(`
    INSERT INTO order_events (id, order_id, status, title, description, actor_role, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  insertEvent.run("ev_1", "ord_demo_live", "placed", "Order Placed", "Payment verified via Razorpay Test API.", "customer", minsAgo(11));
  insertEvent.run("ev_2", "ord_demo_live", "accepted", "Confirmed by Kitchen", "Spice Route Kitchen confirmed your order.", "restaurant_owner", minsAgo(9));
  insertEvent.run("ev_3", "ord_demo_live", "preparing", "Preparing Your Food", "Dum handi & tandoor grill are actively cooking your meal.", "restaurant_owner", minsAgo(4));
  insertEvent.run("ev_4", "ord_hist_1", "placed", "Order Placed", "Payment verified via Razorpay Test API.", "customer", minsAgo(1440));
  insertEvent.run("ev_5", "ord_hist_1", "delivered", "Delivered", "Order delivered with OTP verification.", "restaurant_owner", minsAgo(1405));
  insertEvent.run("ev_6", "ord_hist_2", "placed", "Order Placed", "Paid via SwiftWallet balance.", "customer", minsAgo(4230));
  insertEvent.run("ev_7", "ord_hist_2", "delivered", "Delivered", "Order delivered with OTP verification.", "restaurant_owner", minsAgo(4205));

  const insertMsg = db.prepare(`
    INSERT INTO order_messages (id, order_id, sender_role, sender_name, message, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  insertMsg.run("msg_1", "ord_demo_live", "system", "SwiftBite Dispatch", "Karthik Gowda has been assigned to pick up your order once ready.", minsAgo(8));
  insertMsg.run("msg_2", "ord_demo_live", "rider", "Karthik Gowda", "Hi Aarav! I am waiting outside Spice Route Kitchen. Will depart right after packaging!", minsAgo(3));

  const insertReview = db.prepare(`
    INSERT INTO reviews (id, order_id, user_id, restaurant_id, food_rating, delivery_rating, comment, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertReview.run("rev_1", "ord_hist_1", "usr_cust_aarav", "rest_burger", 5, 5, "Crisp crust on the smash patties and the truffle fries arrived piping hot!", minsAgo(1300));

  const insertWalletTx = db.prepare(`
    INSERT INTO wallet_transactions (id, user_id, type, amount_paise, description, reference_id, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  insertWalletTx.run("wtx_1", "usr_cust_aarav", "credit", 100000, "Initial SwiftWallet welcome top-up", "razorpay_seed", minsAgo(4900));
  insertWalletTx.run("wtx_2", "usr_cust_aarav", "debit", 33728, "Paid for Order #SB-1952 (Sattvik Pure Veg Tiffin)", "ord_hist_2", minsAgo(4230));
  insertWalletTx.run("wtx_3", "usr_cust_aarav", "cashback", 18728, "Loyalty & milestone cashback reward", "promo_cashback", minsAgo(2000));

  db.prepare("INSERT INTO favorites (user_id, restaurant_id, created_at) VALUES (?, ?, ?)").run(
    "usr_cust_aarav",
    "rest_spice",
    isoNow
  );
  db.prepare("INSERT INTO favorites (user_id, restaurant_id, created_at) VALUES (?, ?, ?)").run(
    "usr_cust_aarav",
    "rest_napoli",
    isoNow
  );
}
