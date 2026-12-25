import { createServer } from "node:http";
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import { extname, join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const artifacts = "/opt/cursor/artifacts";
const mime = {
  ".html": "text/html; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
};

const expectedTimes = {
  1: ["12:55 AM", "Flexible", "Flexible", "11:15 AM", "Flexible", "Flexible", "4:45 PM", "Flexible", "Flexible"],
  2: ["Flexible", "10:00 AM", "Flexible", "Flexible", "Flexible", "Flexible", "Flexible", "7:45 PM"],
  3: ["Flexible", "Flexible", "Flexible", "Flexible", "Flexible", "Flexible", "Flexible", "Flexible", "7:00 PM"],
  4: ["Flexible", "9:00 AM", "Flexible", "Flexible", "Flexible", "Flexible", "Flexible", "Flexible", "Flexible"],
  5: ["~10:00 AM", "Flexible", "Flexible", "Flexible", "Flexible", "Flexible", "Flexible", "Flexible", "Flexible", "7:00 PM", "~7:30 PM", "10:25 PM"],
};

const expectedNames = {
  1: [
    "Land BOS",
    "Check in: Aloft Seaport",
    "Gracenote Coffee",
    "Boston Tea Party Museum Tours",
    "Harvard Yard",
    "Harvard Museum of Natural History",
    "DINNER: Black Ruby",
    "Drinks: Parla",
    "Dessert: Bova's Bakery",
  ],
  2: [
    "Blank Street Coffee",
    "The Art of Banksy",
    "BREAKFAST: byChae",
    "LUNCH: Futago Udon",
    "Boston Public Library (McKim)",
    "The Liberty Hotel Lobby",
    "Reflecting Pool (Christian Science)",
    "DINNER: Saltie Girl",
  ],
  3: [
    "COFFEE: George Howell Coffee",
    "Boston City Hall",
    "The Wild Table of Love",
    "Forty Flights",
    "Charles River Esplanade",
    "Beacon Hill & Acorn Street",
    "Boston Common / Freedom Trail",
    "Chinatown",
    "DINNER: Gyu-Kaku Dorchester",
  ],
  4: [
    "COFFEE: Little Wolf Coffee",
    "New England Aquarium",
    "BRUNCH: Boston Public Market",
    "LUNCH: The Barking Crab",
    "Snowport Holiday Market",
    "Newbury Street",
    "Faneuil Hall Marketplace",
    "DINNER: Boston Sail Loft",
    "OFFSUIT",
  ],
  5: [
    "Check out & drop bags at Aloft",
    "COFFEE: Thinking Cup",
    "Frog Pond Ice Skating",
    "View Boston (Prudential)",
    "LUNCH: Yume Ga Arukara",
    "Museum of Bad Art (MOBA)",
    "SoWa Christmas Market",
    "Dessert: Snacks Box Boston",
    "DINNER: Yankee Lobster",
    "Amtrak — South Station",
    "The Lounge — Logan Terminal C",
    "JetBlue B6 2387",
  ],
};

const expectedDrive = {
  1: {
    "Land BOS": "Confirmation",
    "Boston Tea Party Museum Tours": "Ticket",
    "DINNER: Black Ruby": "Reservation",
  },
  2: {
    "The Art of Banksy": "Ticket",
    "DINNER: Saltie Girl": "Reservation",
  },
  3: {
    "DINNER: Gyu-Kaku Dorchester": "Reservation",
  },
  4: {
    "New England Aquarium": "Ticket",
  },
  5: {
    "JetBlue B6 2387": "Confirmation",
  },
};

const expectedLegs = {
  1: [
    { label: "TRANSIT", detail: "Bus 7 · 21m" },
    { label: "WALK", detail: "7m" },
    { label: "TRANSIT", detail: "Red Line · 24m" },
    { label: "WALK", detail: "6m" },
    { label: "WALK", detail: "16m" },
    { label: "TRANSIT", detail: "Red Line · UNVERIFIED" },
    { label: "WALK", detail: "4m" },
    { label: "TRANSIT", detail: "Orange + Bus 7 · 36m" },
  ],
  2: [
    { label: "TRANSIT", detail: "Bus 9 · 15m" },
    { label: "TRANSIT", detail: "Bus 9 · 26m" },
    { label: "WALK", detail: "UNVERIFIED" },
    { label: "TRANSIT", detail: "Green Line · UNVERIFIED" },
    { label: "TRANSIT", detail: "Green D + Red · 19m (or Uber 8m)" },
    { label: "TRANSIT", detail: "Transit · 22m (or Uber 14m · Direct to Saltie Girl 19m)" },
    { label: "TRANSIT", detail: "Bus 39 · 12m (or Walk 17m)" },
    { label: "TRANSIT", detail: "Bus 9 · 27m" },
  ],
  3: [
    { label: "TRANSIT", detail: "Red Line · 27m" },
    { label: "TRANSIT", detail: "Orange 5m · or Walk 9m" },
    { label: "TRANSIT", detail: "Transit · UNVERIFIED" },
    { label: "WALK", detail: "18m" },
    { label: "TRANSIT", detail: "Transit · UNVERIFIED" },
    { label: "WALK", detail: "11m" },
    { label: "WALK", detail: "3m" },
    { label: "WALK", detail: "8m" },
    { label: "TRANSIT", detail: "Red Line · 24m (Computed leave ~6:30 PM)" },
    { label: "TRANSIT", detail: "Bus 10 · 25m" },
  ],
  4: [
    { label: "TRANSIT", detail: "SL2 · 17m" },
    { label: "WALK", detail: "13m" },
    { label: "WALK", detail: "13m" },
    { label: "WALK", detail: "UNVERIFIED" },
    { label: "WALK", detail: "UNVERIFIED" },
    { label: "TRANSIT", detail: "Transit · UNVERIFIED" },
    { label: "TRANSIT", detail: "Transit · UNVERIFIED" },
    { label: "WALK", detail: "6m" },
    { label: "TRANSIT", detail: "Walk 24m · or Transit 22m" },
    { label: "TRANSIT", detail: "SL3 · 19m (or 8m Uber)" },
  ],
  5: [
    { label: "TRANSIT", detail: "Red Line · 29m" },
    { label: "WALK", detail: "6m" },
    { label: "TRANSIT", detail: "Green Line · UNVERIFIED" },
    { label: "TRANSIT", detail: "Transit · UNVERIFIED" },
    { label: "TRANSIT", detail: "SL3 + Fairmount · 31m" },
    { label: "TRANSIT", detail: "Transit · 38m" },
    { label: "TRANSIT", detail: "Transit · UNVERIFIED" },
    { label: "WALK", detail: "5m to Aloft (grab bags) → South Station" },
    { label: "TRANSIT", detail: "SL1 · 25m from South Station (or Uber 10m)" },
  ],
};

const shotNames = {
  1: "day1_wed23_swipe_now.png",
  2: "day2_thu24_swipe_now.png",
  3: "day3_fri25_swipe_now.png",
  4: "day4_sat26_swipe_now.png",
  5: "day5_sun27_swipe_now.png",
};

function serve() {
  const server = createServer((req, res) => {
    const url = new URL(req.url || "/", "http://127.0.0.1");
    let path = decodeURIComponent(url.pathname);
    if (path === "/") path = "/index.html";
    const file = join(root, path);
    if (!file.startsWith(root) || !existsSync(file)) {
      res.writeHead(404);
      res.end("not found");
      return;
    }
    res.writeHead(200, { "content-type": mime[extname(file)] || "application/octet-stream" });
    res.end(readFileSync(file));
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      resolve({ server, port });
    });
  });
}

function scanPrivacy(label, text) {
  const hits = [];
  if (/\b(?:macy|lenny)\b/i.test(text)) hits.push("traveler name");
  if (/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(text)) hits.push("email");
  if (/\b(?:\+?1[-.\s]?)?(?:\(?\d{3}\)?[-.\s]?)\d{3}[-.\s]?\d{4}\b/.test(text)) hits.push("phone");
  if (/\b(?:confirmation|confirm)\s*(?:#|no\.?|number|code|id)\b/i.test(text)) hits.push("confirmation label");
  if (/\b(?:barcode|qr\s*code)\b/i.test(text)) hits.push("barcode");
  if (/\bPNR\b|\brecord locator\b/i.test(text)) hits.push("pnr");
  return hits.map((h) => `${label}: ${h}`);
}

async function audit(page) {
  return page.evaluate(() => {
    const vw = window.innerWidth;
    let overflowX = document.documentElement.scrollWidth > vw + 1 || document.body.scrollWidth > vw + 1;
    let offscreen = 0;
    let smallTaps = 0;
    let tinyText = 0;
    const smallTapEls = [];
    const tinyTextEls = [];
    const offscreenEls = [];

    for (const el of document.querySelectorAll("body *")) {
      const style = getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden") continue;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) continue;
      const inDays = el.id === "days" || el.closest("#days");
      if (!inDays && (style.overflowX === "auto" || style.overflowX === "scroll") && el.scrollWidth > el.clientWidth + 1) {
        overflowX = true;
      }
      if (!inDays && (rect.right > vw + 1 || rect.left < -1)) {
        offscreen += 1;
        if (offscreenEls.length < 8) offscreenEls.push(`${el.tagName}.${el.className}`.slice(0, 80));
      }
    }

    for (const el of document.querySelectorAll("a, button, [role='button'], summary")) {
      const style = getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden") continue;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) continue;
      if (rect.width + 0.5 < 44 || rect.height + 0.5 < 44) {
        smallTaps += 1;
        if (smallTapEls.length < 8) {
          smallTapEls.push(`${el.tagName} ${Math.round(rect.width)}x${Math.round(rect.height)} ${(el.textContent || "").trim().slice(0, 40)}`);
        }
      }
    }

    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const text = (node.textContent || "").trim();
      if (!text) continue;
      const el = node.parentElement;
      if (!el) continue;
      const style = getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden") continue;
      const size = parseFloat(style.fontSize);
      const tag = el.tagName;
      const min = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" ? 16 : 12;
      if (size + 0.01 < min) {
        tinyText += 1;
        if (tinyTextEls.length < 8) tinyTextEls.push(`${tag} ${size}px ${text.slice(0, 40)}`);
      }
    }

    for (const el of document.querySelectorAll("input, textarea, select")) {
      const size = parseFloat(getComputedStyle(el).fontSize);
      if (size + 0.01 < 16) tinyText += 1;
    }

    return { overflowX, offscreen, smallTaps, tinyText, smallTapEls, tinyTextEls, offscreenEls };
  });
}

async function scrollAudit(page) {
  const first = await audit(page);
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  const vh = await page.evaluate(() => window.innerHeight);
  let worst = { ...first };
  for (let y = 0; y < height; y += Math.max(240, vh - 80)) {
    await page.evaluate((top) => window.scrollTo(0, top), y);
    const next = await audit(page);
    worst = {
      overflowX: worst.overflowX || next.overflowX,
      offscreen: worst.offscreen + next.offscreen,
      smallTaps: Math.max(worst.smallTaps, next.smallTaps),
      tinyText: Math.max(worst.tinyText, next.tinyText),
      smallTapEls: worst.smallTapEls.length ? worst.smallTapEls : next.smallTapEls,
      tinyTextEls: worst.tinyTextEls.length ? worst.tinyTextEls : next.tinyTextEls,
      offscreenEls: worst.offscreenEls.length ? worst.offscreenEls : next.offscreenEls,
    };
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  return worst;
}

function fail(msg) {
  throw new Error(msg);
}

async function activeDay(page) {
  return page.locator('.pill[aria-selected="true"]').getAttribute("data-day");
}

async function touchSwipe(page, dx, dy) {
  const box = await page.locator("main").boundingBox();
  if (!box) fail("main missing for swipe");
  const x = Math.round(box.x + box.width / 2);
  const y = Math.round(box.y + Math.min(220, Math.max(80, box.height / 3)));
  const client = await page.context().newCDPSession(page);
  await client.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x, y }],
  });
  await client.send("Input.dispatchTouchEvent", {
    type: "touchMove",
    touchPoints: [{ x: x + Math.round(dx / 2), y: y + Math.round(dy / 2) }],
  });
  await client.send("Input.dispatchTouchEvent", {
    type: "touchMove",
    touchPoints: [{ x: x + dx, y: y + dy }],
  });
  await client.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await client.detach();
}

async function main() {
  mkdirSync(artifacts, { recursive: true });
  const html = existsSync(join(root, "index.html")) ? readFileSync(join(root, "index.html"), "utf8") : "";
  const json = existsSync(join(root, "data.json")) ? readFileSync(join(root, "data.json"), "utf8") : "";
  const tripData = json ? JSON.parse(json) : { days: [] };
  const privacy = [...scanPrivacy("index.html", html), ...scanPrivacy("data.json", json)];
  if (privacy.length) fail(`PII: ${privacy.join("; ")}`);
  if (/docs\.google\.com/i.test(json)) fail("data.json still has docs.google.com URLs");
  const driveFileIds = [
    "1IMYbeuKcB84bMUgkSyUrrEB_slt9-b3e7Pnd3oBy0zk",
    "1WAlIcX-rzx4NfJM9vGli8md6eD56sr4M",
    "1_XcGpKjsUAaSQ-QjlS0PylC9-MUsUYgrOz4EpYmE3WM",
    "1JW0Bu2L9HNaN0sbSAFu1UzwhCAcWswG_CRq29xqLP8k",
    "1BkkNVtPt8oS0NX4rb3GhYvV8O0va1gQT3DQ87lkz_fo",
    "1ubbh56C1CCZ5fev80cvrRXcjLFtmKCzYqTS1AJDpaac",
    "1cir7Dj60l6ejPdKVlsTFdTCFLVJmMFnTslg3EelaqEs",
    "1pw6rEfAwaskx1t1VbSsDCc9iKWJ5HAtiW4wg9wjOitk",
  ];
  for (const id of driveFileIds) {
    if (!json.includes(id)) fail(`data.json missing Drive file ID ${id}`);
  }
  if (!json.includes("1LYavnRjh83iql9-E0pBlEnI8V0CEHEVb")) fail("data.json missing confirmations folder ID");
  if (!json.includes("https://drive.google.com/file/d/1WAlIcX-rzx4NfJM9vGli8md6eD56sr4M/view")) {
    fail("Boston Tea Party PDF Drive link missing");
  }
  if (!json.includes("https://drive.google.com/drive/folders/1LYavnRjh83iql9-E0pBlEnI8V0CEHEVb")) {
    fail("confirmations folder link missing");
  }
  const day1 = (tripData.days || []).find((day) => day.n === 1);
  if (!day1) fail("day 1 missing");
  if ((day1.stops || []).some((stop) => stop.name === "Faneuil Hall Tree & Lights")) {
    fail("day 1 still has Faneuil Hall Tree & Lights");
  }
  if (/Faneuil/i.test(day1.route || "")) fail("day 1 route still includes Faneuil Hall");
  if (!/Black%20Ruby/.test(day1.route || "") || !/Parla/.test(day1.route || "")) {
    fail("day 1 route missing Black Ruby or Parla");
  }
  const blackRuby = (day1.stops || []).find((stop) => stop.name === "DINNER: Black Ruby");
  if (!blackRuby || blackRuby.transit !== "Red Line · UNVERIFIED") {
    fail(`Black Ruby transit ${blackRuby && blackRuby.transit}`);
  }
  const day4 = (tripData.days || []).find((day) => day.n === 4);
  const faneuil = day4 && (day4.stops || []).find((stop) => stop.name === "Faneuil Hall Marketplace");
  if (!faneuil || faneuil.note !== "Christmas Tree & Holiday Lights · Open til 9p") {
    fail(`day 4 Faneuil Hall Marketplace note ${faneuil && faneuil.note}`);
  }
  const day3 = (tripData.days || []).find((day) => day.n === 3);
  const wantDay4Note = "Optional if time allows: USS Constitution Museum (Sat 10 AM–5 PM)";
  if (!day3 || day3.note) fail(`day 3 unexpected note ${day3 && day3.note}`);
  if ((day3.stops || []).length !== 9) fail(`day 3 stop count ${(day3.stops || []).length}`);
  if ((day4.stops || []).length !== 9) fail(`day 4 stop count ${(day4.stops || []).length}`);
  const day5 = (tripData.days || []).find((day) => day.n === 5);
  if ((day5.stops || []).length !== 12) fail(`day 5 stop count ${(day5.stops || []).length}`);
  if (!day4 || day4.note !== wantDay4Note) fail(`day 4 note ${day4 && day4.note}`);
  if (!(day3.stops || []).some((stop) => stop.name === "The Wild Table of Love")) {
    fail("day 3 missing The Wild Table of Love");
  }
  if (!(day3.stops || []).some((stop) => stop.name === "Forty Flights")) {
    fail("day 3 missing Forty Flights");
  }
  if ((day4.stops || []).some((stop) => stop.name === "The Wild Table of Love" || stop.name === "Forty Flights" || stop.name === "USS Constitution Museum")) {
    fail("day 4 still has a Charlestown stop");
  }
  if ((day3.stops || []).some((stop) => stop.name === "Newbury Street")) {
    fail("day 3 still has Newbury Street");
  }
  const newbury = (day4.stops || []).find((stop) => stop.name === "Newbury Street");
  if (!newbury || newbury.note !== "Stroll & shops OPEN" || newbury.transit !== "Transit · UNVERIFIED") {
    fail(`day 4 Newbury Street ${newbury && newbury.note} ${newbury && newbury.transit}`);
  }
  const barking = (day4.stops || []).find((stop) => stop.name === "LUNCH: The Barking Crab");
  if (!barking || barking.transit !== "Walk · UNVERIFIED") {
    fail(`Barking Crab transit ${barking && barking.transit}`);
  }
  const snowport = (day4.stops || []).find((stop) => stop.name === "Snowport Holiday Market");
  if (
    !snowport ||
    snowport.time !== "Flexible" ||
    snowport.note !== "100 Seaport Blvd · Sat 10a–9p · Free admission" ||
    snowport.transit !== "Transit · UNVERIFIED"
  ) {
    fail(`Snowport ${snowport && snowport.time} ${snowport && snowport.note} ${snowport && snowport.transit}`);
  }
  const beacon = (day3.stops || []).find((stop) => stop.name === "Beacon Hill & Acorn Street");
  if (!beacon || beacon.transit !== "Walk · 3m") fail(`Beacon Hill transit ${beacon && beacon.transit}`);
  const cityHall = (day3.stops || []).find((stop) => stop.name === "Boston City Hall");
  if (!cityHall || cityHall.transit !== "Transit · UNVERIFIED") fail(`City Hall transit ${cityHall && cityHall.transit}`);
  const forty = (day3.stops || []).find((stop) => stop.name === "Forty Flights");
  if (!forty || forty.transit !== "Transit · UNVERIFIED") fail(`Forty Flights transit ${forty && forty.transit}`);
  const gyu = (day3.stops || []).find((stop) => stop.name === "DINNER: Gyu-Kaku Dorchester");
  if (!gyu || gyu.time !== "7:00 PM" || gyu.tag !== "RESERVED") fail(`Gyu-Kaku ${gyu && gyu.time} ${gyu && gyu.tag}`);
  const aquarium = (day4.stops || []).find((stop) => stop.name === "New England Aquarium");
  if (!aquarium || aquarium.time !== "9:00 AM" || aquarium.tag !== "RESERVED") {
    fail(`Aquarium ${aquarium && aquarium.time} ${aquarium && aquarium.tag}`);
  }
  for (const day of tripData.days || []) {
    const rawLegs = [day.leadTransit, ...(day.stops || []).map((stop) => stop.transit)].filter(Boolean);
    if (rawLegs.length !== expectedLegs[day.n].length) {
      fail(`day ${day.n} data legs ${rawLegs.length} != ${expectedLegs[day.n].length}`);
    }
  }
  if (/innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function|data:| on[a-z]+=/i.test(html)) {
    fail("index.html still has an unsafe HTML sink or data URL");
  }

  const { server, port } = await serve();
  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width: 393, height: 852 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
    userAgent:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
  });
  const page = await context.newPage();
  const consoleErrors = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => consoleErrors.push(String(err)));

  const base = `http://127.0.0.1:${port}`;
  const report = [];

  try {
    for (const day of [1, 2, 3, 4, 5]) {
      await page.goto(`${base}/?day=${day}`, { waitUntil: "networkidle" });
      await page.waitForSelector("[data-stop]");
      const names = await page.$$eval("[data-stop]", (els) => els.map((el) => el.getAttribute("data-name")));
      const times = await page.$$eval("[data-stop]", (els) => els.map((el) => el.getAttribute("data-time")));
      if (names.length !== expectedTimes[day].length) {
        fail(`day ${day} stop count ${names.length} != ${expectedTimes[day].length}`);
      }
      if (JSON.stringify(times) !== JSON.stringify(expectedTimes[day])) {
        fail(`day ${day} times ${JSON.stringify(times)} != ${JSON.stringify(expectedTimes[day])}`);
      }
      if (JSON.stringify(names) !== JSON.stringify(expectedNames[day])) {
        fail(`day ${day} names ${JSON.stringify(names)} != ${JSON.stringify(expectedNames[day])}`);
      }
      if (day === 4) {
        const faneuilNote = await page.locator('[data-name="Faneuil Hall Marketplace"] .note').innerText();
        if (faneuilNote !== "Christmas Tree & Holiday Lights · Open til 9p") {
          fail(`day 4 Faneuil Hall Marketplace note ${faneuilNote}`);
        }
      }
      const dayNote = page.locator("[data-day-note]");
      if (day === 4) {
        if ((await dayNote.count()) !== 1) fail(`day 4 day-note count ${await dayNote.count()}`);
        const dayNoteText = await dayNote.innerText();
        if (dayNoteText !== wantDay4Note) fail(`day 4 day-note ${dayNoteText}`);
        const notePlace = await page.evaluate(() => {
          const head = document.querySelector(".dayhead");
          const alarm = head && head.querySelector("[data-alarm]");
          const note = head && head.querySelector("[data-day-note]");
          const route = head && head.querySelector(".route");
          const style = note ? getComputedStyle(note) : null;
          return {
            between: Boolean(alarm && note && route && alarm.nextElementSibling === note && note.nextElementSibling === route),
            alarmHasNote: Boolean(alarm && /Optional if time allows/.test(alarm.textContent || "")),
            fontSize: style ? style.fontSize : "",
            lineHeight: style ? style.lineHeight : "",
            marginTop: style ? style.marginTop : "",
          };
        });
        if (!notePlace.between) fail("day 4 note is not between alarm and route");
        if (notePlace.alarmHasNote) fail("day 4 note leaked into data-alarm");
        if (notePlace.fontSize !== "13px") fail(`day 4 note fontSize ${notePlace.fontSize}`);
        if (notePlace.lineHeight !== "18px") fail(`day 4 note lineHeight ${notePlace.lineHeight}`);
        if (notePlace.marginTop !== "8px") fail(`day 4 note marginTop ${notePlace.marginTop}`);
      } else if ((await dayNote.count()) !== 0) {
        fail(`day ${day} unexpected day-note`);
      }
      const drives = await page.$$eval("[data-stop]", (els) =>
        els.map((el) => ({
          name: el.getAttribute("data-name"),
          labels: [...el.querySelectorAll(".chip")].map((chip) => chip.textContent.trim()),
        }))
      );
      for (const stop of drives) {
        if (stop.labels.some((label) => label === "Confirm" || label === "Maps")) {
          fail(`day ${day} ${stop.name} chip ${stop.labels.join(",")}`);
        }
        const want = expectedDrive[day][stop.name];
        if (want) {
          if (stop.labels.length !== 1 || stop.labels[0] !== want) {
            fail(`day ${day} ${stop.name} chips ${JSON.stringify(stop.labels)} != ${want}`);
          }
        } else if (stop.labels.length) {
          fail(`day ${day} ${stop.name} unexpected chips ${JSON.stringify(stop.labels)}`);
        }
      }
      const chipLayout = await page.$$eval("[data-stop]", (els) =>
        els.flatMap((el) => {
          const chip = el.querySelector(".chip");
          if (!chip) return [];
          const when = el.querySelector(".when").getBoundingClientRect();
          const chipBox = chip.getBoundingClientRect();
          const card = el.getBoundingClientRect();
          const marks = chip.closest(".chips");
          const badge = marks ? marks.querySelector(".tag, .warn, .live") : null;
          const badgeBox = badge ? badge.getBoundingClientRect() : null;
          return [
            {
              name: el.getAttribute("data-name"),
              inMarks: Boolean(marks),
              inRight: chipBox.left + 1 >= when.right,
              sameRow: badgeBox
                ? chipBox.top < badgeBox.bottom && chipBox.bottom > badgeBox.top
                : chipBox.top >= when.top - 1,
              bottomGap: Math.round(card.bottom - chipBox.bottom),
            },
          ];
        })
      );
      for (const item of chipLayout) {
        if (!item.inMarks) fail(`day ${day} ${item.name} chip left the badge row`);
        if (!item.inRight) fail(`day ${day} ${item.name} chip sits under the time column`);
        if (!item.sameRow) fail(`day ${day} ${item.name} chip is not on the badge row`);
        if (item.bottomGap > 16) fail(`day ${day} ${item.name} leftover gap ${item.bottomGap}`);
      }
      const legs = await page.$$eval(".transit", (els) =>
        els.map((el) => ({
          label: (el.querySelector("span")?.textContent || "").trim(),
          detail: [...el.childNodes]
            .filter((node) => node.nodeType === Node.TEXT_NODE)
            .map((node) => node.textContent)
            .join("")
            .trim(),
        }))
      );
      if (JSON.stringify(legs) !== JSON.stringify(expectedLegs[day])) {
        fail(`day ${day} legs ${JSON.stringify(legs)} != ${JSON.stringify(expectedLegs[day])}`);
      }
      if (legs.some((leg) => leg.label === "WALK" && /^walk\b/i.test(leg.detail))) {
        fail(`day ${day} walk leg still repeats Walk`);
      }
      if (legs.some((leg) => leg.label === "TRANSIT" && /^walk\s*·/i.test(leg.detail))) {
        fail(`day ${day} walking leg labeled TRANSIT`);
      }
      const pending = await page.locator("body").innerText();
      if (day === 1 && !pending.includes("Confirmation pending")) fail("day 1 missing Confirmation pending");
      const alarm = await page.locator("[data-alarm]").innerText();
      if (!alarm.includes("Computed Alarm")) fail(`day ${day} missing Computed Alarm label`);
      const dayBar = await page.evaluate(() => {
        const days = document.getElementById("days");
        const style = getComputedStyle(days);
        const active = days.querySelector('.pill[aria-selected="true"]');
        const header = document.querySelector("header").getBoundingClientRect();
        return {
          wrap: style.flexWrap,
          overflowX: style.overflowX,
          pageOverflow: document.documentElement.scrollWidth > window.innerWidth + 1 || document.body.scrollWidth > window.innerWidth + 1,
          barScrolls: days.scrollWidth > days.clientWidth + 1,
          activeVisible: active ? active.getBoundingClientRect().left >= -1 && active.getBoundingClientRect().right <= window.innerWidth + 1 : false,
          headerHeight: Math.round(header.height),
        };
      });
      if (dayBar.wrap !== "nowrap") fail(`day ${day} day bar wraps`);
      if (dayBar.overflowX !== "auto" && dayBar.overflowX !== "scroll") fail(`day ${day} day bar overflow ${dayBar.overflowX}`);
      if (dayBar.pageOverflow) fail(`day ${day} page overflowX`);
      if (dayBar.barScrolls && dayBar.overflowX !== "auto" && dayBar.overflowX !== "scroll") {
        fail(`day ${day} overflowing day bar is not scrollable`);
      }
      if (!dayBar.activeVisible) fail(`day ${day} active pill not in view`);
      const fonts = await page.evaluate(() => {
        const header = getComputedStyle(document.querySelector("h1")).fontFamily;
        const picks = ["body", "h1", ".pill", ".when", ".name", ".note", ".chip", ".info-btn", ".route"];
        return picks.map((sel) => {
          const el = document.querySelector(sel);
          return { sel, family: el ? getComputedStyle(el).fontFamily : "", header };
        });
      });
      const headerFont = fonts[0].header;
      if (!/Iowan Old Style|Palatino|Times New Roman|serif/i.test(headerFont)) fail(`day ${day} header font ${headerFont}`);
      for (const item of fonts) {
        if (item.family !== headerFont) fail(`day ${day} ${item.sel} font ${item.family} != ${headerFont}`);
      }
      const metrics = await scrollAudit(page);
      await page.screenshot({ path: join(artifacts, shotNames[day]), fullPage: false });
      report.push({ day, stops: names.length, ...metrics });
      if (metrics.overflowX !== false) fail(`day ${day} overflowX`);
      if (metrics.offscreen !== 0) fail(`day ${day} offscreen ${metrics.offscreen} ${metrics.offscreenEls.join(" | ")}`);
      if (metrics.smallTaps !== 0) fail(`day ${day} smallTaps ${metrics.smallTaps} ${metrics.smallTapEls.join(" | ")}`);
      if (metrics.tinyText !== 0) fail(`day ${day} tinyText ${metrics.tinyText} ${metrics.tinyTextEls.join(" | ")}`);
    }

    await page.goto(`${base}/?day=1`, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Info" }).click();
    await page.waitForSelector("[data-info]");
    const infoMetrics = await scrollAudit(page);
    const infoFonts = await page.evaluate(() => {
      const header = getComputedStyle(document.querySelector("h1")).fontFamily;
      return ["#infoTitle", ".block p", ".rowlink", ".close-btn"].map((sel) => ({
        sel,
        family: getComputedStyle(document.querySelector(sel)).fontFamily,
        header,
      }));
    });
    for (const item of infoFonts) {
      if (item.family !== item.header) fail(`info ${item.sel} font ${item.family} != ${item.header}`);
    }
    await page.screenshot({ path: join(artifacts, "info_drawer_swipe_now.png"), fullPage: false });
    report.push({ day: "info", ...infoMetrics });
    if (infoMetrics.overflowX !== false) fail("info overflowX");
    if (infoMetrics.offscreen !== 0) fail(`info offscreen ${infoMetrics.offscreen} ${infoMetrics.offscreenEls.join(" | ")}`);
    if (infoMetrics.smallTaps !== 0) fail(`info smallTaps ${infoMetrics.smallTaps} ${infoMetrics.smallTapEls.join(" | ")}`);
    if (infoMetrics.tinyText !== 0) fail(`info tinyText ${infoMetrics.tinyText} ${infoMetrics.tinyTextEls.join(" | ")}`);
    const close = page.getByRole("button", { name: /close/i });
    const box = await close.boundingBox();
    if (!box || box.width < 44 || box.height < 44) fail("info close tap target");
    await close.click();

    await page.goto(`${base}/?day=1`, { waitUntil: "networkidle" });
    await page.waitForSelector("[data-stop]");
    if ((await activeDay(page)) !== "1") fail("swipe setup day 1");
    const dayBox = await page.locator("#days").boundingBox();
    if (!dayBox) fail("day bar missing");
    const dayClient = await page.context().newCDPSession(page);
    const dayX = Math.round(dayBox.x + dayBox.width - 24);
    const dayY = Math.round(dayBox.y + dayBox.height / 2);
    await dayClient.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: dayX, y: dayY }] });
    await dayClient.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: dayX - 40, y: dayY }] });
    await dayClient.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: dayX - 90, y: dayY }] });
    await dayClient.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await dayClient.detach();
    await page.waitForTimeout(200);
    if ((await activeDay(page)) !== "1") fail("day bar swipe changed days");
    await touchSwipe(page, -80, 4);
    await page.waitForFunction(() => document.querySelector('.pill[aria-selected="true"]')?.getAttribute("data-day") === "2");
    if ((await activeDay(page)) !== "2") fail("swipe left did not switch Day 1 -> Day 2");
    if (new URL(page.url()).hash) fail(`swipe left hash ${page.url()}`);
    const afterLeft = await audit(page);
    if (afterLeft.overflowX !== false) fail("swipe left overflowX");
    if (afterLeft.offscreen !== 0) fail(`swipe left offscreen ${afterLeft.offscreen}`);

    await touchSwipe(page, 80, -3);
    await page.waitForFunction(() => document.querySelector('.pill[aria-selected="true"]')?.getAttribute("data-day") === "1");
    if ((await activeDay(page)) !== "1") fail("swipe right did not switch Day 2 -> Day 1");
    if (new URL(page.url()).hash) fail(`swipe right hash ${page.url()}`);
    const afterRight = await audit(page);
    if (afterRight.overflowX !== false) fail("swipe right overflowX");
    if (afterRight.offscreen !== 0) fail(`swipe right offscreen ${afterRight.offscreen}`);

    await page.evaluate(() => window.scrollTo(0, 0));
    await touchSwipe(page, 8, -140);
    await page.waitForTimeout(200);
    if ((await activeDay(page)) !== "1") fail("vertical scroll switched days");
    const scrolled = await page.evaluate(() => window.scrollY);
    if (scrolled < 20) fail(`vertical swipe did not scroll, scrollY=${scrolled}`);
    const mapsButtons = await page.locator("main .chip", { hasText: /^Maps$/ }).count();
    if (mapsButtons !== 0) fail(`stop cards still show ${mapsButtons} Maps buttons`);
    const confirmLabels = await page.locator("body").innerText();
    if (/\bConfirm\b/.test(confirmLabels) || /Confirm pending/.test(confirmLabels)) fail("Confirm label still rendered");

    await page.goto(`${base}/?day=1`, { waitUntil: "networkidle" });
    await page.waitForSelector("[data-stop]");
    const coffee = page.locator('[data-name="Gracenote Coffee"]');
    const coffeeMaps = await coffee.getAttribute("data-maps");
    if (!coffeeMaps || /\/maps\/dir\/|travelmode=walking/i.test(coffeeMaps)) fail(`coffee maps ${coffeeMaps}`);
    if (!/^https:\/\/(www\.google\.com\/maps\/search\/|maps\.google\.com\/|maps\.app\.goo\.gl\/)/i.test(coffeeMaps)) {
      fail(`coffee maps not a place URL ${coffeeMaps}`);
    }
    const coffeePopup = page.waitForEvent("popup");
    await coffee.locator(".stop-link").click();
    const coffeePage = await coffeePopup;
    await coffeePage.waitForLoadState("domcontentloaded");
    const coffeeOpened = coffeePage.url();
    if (/\/maps\/dir\/|travelmode=walking/i.test(coffeeOpened)) fail(`card opened directions ${coffeeOpened}`);
    if (!/google\.com\/maps|maps\.app\.goo\.gl/i.test(coffeeOpened)) fail(`card opened ${coffeeOpened}`);
    await coffeePage.close();

    const dinner = page.locator('[data-name="DINNER: Black Ruby"]');
    const confirmChip = dinner.locator(".chip", { hasText: /^Reservation$/ });
    if ((await confirmChip.count()) !== 1) fail("Black Ruby missing Reservation chip");
    const confirmBox = await confirmChip.boundingBox();
    if (!confirmBox || confirmBox.width < 44 || confirmBox.height < 44) fail("Reservation tap target");
    const confirmHref = await confirmChip.getAttribute("href");
    if (!confirmHref || !/^https:\/\/drive\.google\.com\/file\/d\/1JW0Bu2L9HNaN0sbSAFu1UzwhCAcWswG_CRq29xqLP8k\/view/i.test(confirmHref)) {
      fail(`Reservation href ${confirmHref}`);
    }
    const confirmPopup = page.waitForEvent("popup");
    await confirmChip.click();
    const confirmPage = await confirmPopup;
    await confirmPage.waitForLoadState("domcontentloaded");
    const confirmOpened = confirmPage.url();
    if (/google\.com\/maps|maps\.app\.goo\.gl/i.test(confirmOpened)) fail(`Reservation opened Maps ${confirmOpened}`);
    await confirmPage.close();

    const chipShots = [
      { day: 1, name: "Land BOS", file: "chip_land_bos.png" },
      { day: 1, name: "DINNER: Black Ruby", file: "chip_black_ruby.png" },
      { day: 2, name: "DINNER: Saltie Girl", file: "chip_saltie_girl.png" },
    ];
    for (const shot of chipShots) {
      await page.goto(`${base}/?day=${shot.day}`, { waitUntil: "networkidle" });
      await page.waitForSelector("[data-stop]");
      const card = page.locator(`[data-name="${shot.name}"]`);
      await card.scrollIntoViewIfNeeded();
      await page.screenshot({ path: join(artifacts, shot.file), fullPage: false });
    }

    await page.goto(`${base}/?day=1`, { waitUntil: "networkidle" });
    await page.waitForSelector("[data-stop]");
    await page.evaluate(() => window.scrollTo(0, 0));
    let swipePopup = false;
    const onSwipePopup = () => {
      swipePopup = true;
    };
    page.on("popup", onSwipePopup);
    await touchSwipe(page, -80, 4);
    await page.waitForFunction(() => document.querySelector('.pill[aria-selected="true"]')?.getAttribute("data-day") === "2");
    await page.waitForTimeout(250);
    await touchSwipe(page, 80, -3);
    await page.waitForFunction(() => document.querySelector('.pill[aria-selected="true"]')?.getAttribute("data-day") === "1");
    await page.waitForTimeout(250);
    page.off("popup", onSwipePopup);
    if (swipePopup) fail("swipe opened a Maps popup");

    report.push({
      swipe: {
        leftToDay2: true,
        rightToDay1: true,
        verticalKeptDay1: true,
        verticalScrollY: scrolled,
        afterLeft,
        afterRight,
        mapsButtons: 0,
        cardMaps: coffeeMaps,
        confirmationIndependent: true,
        swipeOpenedMaps: false,
      },
    });

    await page.goto(`${base}/?now=2026-12-24T10:15`, { waitUntil: "networkidle" });
    await page.waitForSelector("[data-stop]");
    if ((await activeDay(page)) !== "2") fail(`now Day 2 expected, got ${await activeDay(page)}`);
    const banksy = page.locator('[data-name="The Art of Banksy"]');
    await banksy.waitFor();
    const live = await banksy.locator("[data-live]").innerText();
    const liveKind = await banksy.locator("[data-live]").getAttribute("data-live");
    if (liveKind !== "NOW" && liveKind !== "NEXT") fail(`Banksy live kind ${liveKind}`);
    if (live !== "NOW" && live !== "UP NEXT") fail(`Banksy live pill ${live}`);
    await page.waitForFunction(() => {
      const card = document.querySelector('[data-name="The Art of Banksy"]');
      if (!card) return false;
      const rect = card.getBoundingClientRect();
      return window.scrollY > 40 && rect.top < window.innerHeight && rect.bottom > 0;
    });
    const nowScroll = await page.evaluate(() => window.scrollY);
    await page.screenshot({ path: join(artifacts, "now_day2_banksy.png"), fullPage: false });
    const nowMetrics = await audit(page);
    if (nowMetrics.overflowX !== false) fail("now Day 2 overflowX");
    if (nowMetrics.offscreen !== 0) fail(`now Day 2 offscreen ${nowMetrics.offscreen}`);

    await page.goto(`${base}/?now=2026-12-22T20:00`, { waitUntil: "networkidle" });
    await page.waitForSelector("[data-stop]");
    if ((await activeDay(page)) !== "1") fail(`pre-trip expected Day 1, got ${await activeDay(page)}`);
    const preScroll = await page.evaluate(() => window.scrollY);
    if (preScroll > 2) fail(`pre-trip scrolled to ${preScroll}`);
    const liveCount = await page.locator("[data-live]").count();
    if (liveCount !== 0) fail("pre-trip showed NOW/NEXT");
    await page.screenshot({ path: join(artifacts, "now_pretrip_day1.png"), fullPage: false });
    report.push({
      now: {
        day2Banksy: live,
        day2ScrollY: nowScroll,
        preTripDay1: true,
        preTripScrollY: preScroll,
        preTripLive: liveCount,
      },
    });

    async function liveFocusState() {
      return page.evaluate(() => {
        const liveEl = document.querySelector('[data-live="NEXT"]');
        const card = document.querySelector('[data-name="BREAKFAST: byChae"]');
        const header = document.querySelector("header").getBoundingClientRect();
        const rect = card ? card.getBoundingClientRect() : null;
        return {
          day: document.querySelector('.pill[aria-selected="true"]')?.getAttribute("data-day") || "",
          hash: location.hash,
          search: location.search,
          scrollY: window.scrollY,
          liveKind: liveEl ? liveEl.getAttribute("data-live") : "",
          liveText: liveEl ? liveEl.textContent.trim() : "",
          cardName: card ? card.getAttribute("data-name") : "",
          cardStop: card ? card.getAttribute("data-stop") : "",
          cardBelowHeader: Boolean(rect && rect.top >= header.bottom - 2 && rect.bottom > header.bottom && rect.top < window.innerHeight),
        };
      });
    }

    async function waitForLiveFocus(label) {
      await page.waitForSelector("[data-stop]");
      await page.waitForFunction(() => {
        const card = document.querySelector('[data-name="BREAKFAST: byChae"]');
        const liveEl = document.querySelector('[data-live="NEXT"]');
        if (!card || !liveEl) return false;
        const header = document.querySelector("header").getBoundingClientRect();
        const rect = card.getBoundingClientRect();
        return (
          document.querySelector('.pill[aria-selected="true"]')?.getAttribute("data-day") === "2" &&
          location.hash === "" &&
          window.scrollY > 0 &&
          rect.top >= header.bottom - 2 &&
          rect.bottom > header.bottom &&
          rect.top < window.innerHeight
        );
      }, null, { timeout: 5000 });
      const state = await liveFocusState();
      if (state.day !== "2") fail(`${label} day ${state.day}`);
      if (state.hash !== "") fail(`${label} hash ${state.hash}`);
      if (!(state.scrollY > 0)) fail(`${label} scrollY ${state.scrollY}`);
      if (state.liveKind !== "NEXT") fail(`${label} live ${state.liveKind}`);
      if (state.liveText !== "UP NEXT") fail(`${label} live text ${state.liveText}`);
      if (state.cardName !== "BREAKFAST: byChae") fail(`${label} card ${state.cardName}`);
      if (state.cardStop !== "3") fail(`${label} data-stop ${state.cardStop}`);
      if (!state.cardBelowHeader) fail(`${label} focused card not below sticky header`);
      return state;
    }

    await page.goto(`${base}/?now=2026-12-24T12:29`, { waitUntil: "networkidle" });
    const firstLive = await waitForLiveFocus("first load 12:29");
    await page.screenshot({ path: join(artifacts, "now_day2_1229_current.png"), fullPage: false });

    const currentLook = await page.evaluate(() => {
      const parseRgb = (value) => {
        const match = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(value);
        return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : null;
      };
      const isDark = (value) => {
        const rgb = parseRgb(value);
        return Boolean(rgb && rgb[0] < 40 && rgb[1] < 40 && rgb[2] < 40);
      };
      const focus = document.querySelector(".stop.focus");
      const reserved = [...document.querySelectorAll(".stop.reserved")].filter((el) => !el.classList.contains("focus"));
      const flight = [...document.querySelectorAll(".stop.flight")].filter((el) => !el.classList.contains("focus"));
      const stops = [...document.querySelectorAll(".stop")];
      const focusIndex = stops.findIndex((el) => el.classList.contains("focus"));
      const past = stops.slice(0, Math.max(0, focusIndex));
      const upcoming = stops.slice(focusIndex + 1);
      const focusStyle = focus ? getComputedStyle(focus) : null;
      const plain = document.querySelector(".stop:not(.focus):not(.reserved):not(.flight)");
      return {
        reservedLeft: reserved.map((el) => getComputedStyle(el).borderLeftWidth),
        flightLeft: flight.map((el) => getComputedStyle(el).borderLeftWidth),
        focusLeftWidth: focusStyle ? focusStyle.borderLeftWidth : "",
        focusLeftColor: focusStyle ? focusStyle.borderLeftColor : "",
        focusDark: focusStyle ? isDark(focusStyle.borderLeftColor) : false,
        focusBg: focusStyle ? focusStyle.backgroundColor : "",
        plainBg: plain ? getComputedStyle(plain).backgroundColor : "",
        pastCount: past.length,
        pastClassed: past.every((el) => el.classList.contains("past")),
        upcomingPast: upcoming.some((el) => el.classList.contains("past")),
        liveBg: (() => {
          const liveEl = document.querySelector(".live");
          return liveEl ? getComputedStyle(liveEl).backgroundColor : "";
        })(),
        liveColor: (() => {
          const liveEl = document.querySelector(".live");
          return liveEl ? getComputedStyle(liveEl).color : "";
        })(),
      };
    });
    if (!currentLook.reservedLeft.length || currentLook.reservedLeft.some((width) => width !== "1px")) {
      fail(`reserved left border ${JSON.stringify(currentLook.reservedLeft)}`);
    }
    if (parseFloat(currentLook.focusLeftWidth) < 4) fail(`focus left border ${currentLook.focusLeftWidth}`);
    if (!currentLook.focusDark) fail(`focus left color ${currentLook.focusLeftColor}`);
    if (!currentLook.focusBg || currentLook.focusBg === currentLook.plainBg) {
      fail(`focus background ${currentLook.focusBg} vs ${currentLook.plainBg}`);
    }
    if (currentLook.pastCount < 1 || !currentLook.pastClassed) fail("past stops missing .past");
    if (currentLook.upcomingPast) fail("upcoming stop marked .past");

    await page.goto(`${base}/?day=1`, { waitUntil: "networkidle" });
    await page.waitForSelector("[data-stop]");
    const flightLook = await page.evaluate(() => {
      const flight = [...document.querySelectorAll(".stop.flight")].filter((el) => !el.classList.contains("focus"));
      return flight.map((el) => getComputedStyle(el).borderLeftWidth);
    });
    if (!flightLook.length || flightLook.some((width) => width !== "1px")) {
      fail(`flight left border ${JSON.stringify(flightLook)}`);
    }

    await page.goto(`${base}/?day=2`, { waitUntil: "networkidle" });
    await page.waitForSelector("[data-stop]");
    const explicitDay = await page.evaluate(() => ({
      day: document.querySelector('.pill[aria-selected="true"]')?.getAttribute("data-day") || "",
      scrollY: window.scrollY,
      live: document.querySelectorAll("[data-live]").length,
    }));
    if (explicitDay.day !== "2") fail(`explicit ?day=2 selected ${explicitDay.day}`);
    if (explicitDay.scrollY > 2) fail(`explicit ?day=2 auto-scrolled to ${explicitDay.scrollY}`);
    if (explicitDay.live !== 0) fail("explicit ?day=2 showed live pill");

    await page.goto(`${base}/?now=2026-12-24T12:29`, { waitUntil: "networkidle" });
    await waitForLiveFocus("reload setup 12:29");
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.reload({ waitUntil: "networkidle" });
    const afterReload = await waitForLiveFocus("reload 12:29");

    await page.goto("about:blank");
    await page.goto(`${base}/?now=2026-12-24T12:29#day2`, { waitUntil: "networkidle" });
    const staleHash = await waitForLiveFocus("stale #day2 hash");
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.reload({ waitUntil: "networkidle" });
    const staleReload = await waitForLiveFocus("reload stale #day2 hash");

    report.push({
      reload: {
        firstLive,
        afterReload,
        staleHash,
        staleReload,
        currentLook,
        flightLook,
        explicitDay,
      },
    });

    const totalStops = Object.values(expectedTimes).reduce((n, arr) => n + arr.length, 0);
    if (totalStops !== 47) fail(`expected 47 stops, got ${totalStops}`);
    if (consoleErrors.length) fail(`consoleErrors: ${consoleErrors.join(" | ")}`);

    const rendered = await page.content();
    const renderedHits = scanPrivacy("rendered", rendered);
    if (renderedHits.length) fail(`PII: ${renderedHits.join("; ")}`);

    await page.goto(`${base}/?day=1`, { waitUntil: "networkidle" });
    await page.waitForSelector("[data-stop]");
    const hrefs = await page.$$eval("a[href]", (els) => els.map((el) => el.getAttribute("href")));
    if (!hrefs.length) fail("day 1 rendered no links");
    if (hrefs.some((href) => !/^https?:\/\//i.test(href))) fail(`unsafe href ${hrefs.find((href) => !/^https?:\/\//i.test(href))}`);
    const dayLinkAttrs = await page.$$eval("a[href]", (els) =>
      els.map((el) => ({ href: el.getAttribute("href"), target: el.getAttribute("target"), rel: el.getAttribute("rel") }))
    );
    const unsafeDayLink = dayLinkAttrs.find((link) => link.target !== "_blank" || link.rel !== "noopener noreferrer");
    if (unsafeDayLink) fail(`day link missing target/rel ${unsafeDayLink.href}`);
    await page.getByRole("button", { name: "Info" }).click();
    await page.waitForSelector("[data-info]");
    const infoHrefs = await page.$$eval("#sheet a[href]", (els) => els.map((el) => el.getAttribute("href")));
    if (!infoHrefs.length) fail("info rendered no links");
    if (infoHrefs.some((href) => !/^https?:\/\//i.test(href))) fail(`unsafe info href ${infoHrefs.find((href) => !/^https?:\/\//i.test(href))}`);
    const infoLinkAttrs = await page.$$eval("#sheet a[href]", (els) =>
      els.map((el) => ({ href: el.getAttribute("href"), target: el.getAttribute("target"), rel: el.getAttribute("rel") }))
    );
    const unsafeInfoLink = infoLinkAttrs.find((link) => link.target !== "_blank" || link.rel !== "noopener noreferrer");
    if (unsafeInfoLink) fail(`info link missing target/rel ${unsafeInfoLink.href}`);
    await page.getByRole("button", { name: /close/i }).click();

    await page.route("**/data.json", async (route) => {
      const data = JSON.parse(readFileSync(join(root, "data.json"), "utf8"));
      data.days[0].route = "javascript:alert(1)";
      data.days[0].stops[1].maps = "javascript:alert(1)";
      data.days[0].stops[3].drive = { href: "data:text/html,hi", label: "Ticket" };
      data.info.hotel.maps = "javascript:alert(1)";
      data.info.vaultFolder = "data:text/html,vault";
      await route.fulfill({ contentType: "application/json; charset=utf-8", body: JSON.stringify(data) });
    });
    await page.goto(`${base}/?day=1`, { waitUntil: "networkidle" });
    await page.waitForSelector("[data-stop]");
    const blocked = await page.$$eval("a[href]", (els) => els.map((el) => el.getAttribute("href")));
    if (blocked.some((href) => /^(javascript|data):/i.test(href))) fail("unsafe scheme rendered");
    if (await page.locator("a.route").count()) fail("javascript route still linked");
    await page.getByRole("button", { name: "Info" }).click();
    await page.waitForSelector("[data-info]");
    const blockedInfo = await page.$$eval("#sheet a[href]", (els) => els.map((el) => el.getAttribute("href")));
    if (blockedInfo.some((href) => /^(javascript|data):/i.test(href))) fail("unsafe info scheme rendered");
    await page.unroute("**/data.json");
    report.push({ hrefs: hrefs.length, infoHrefs: infoHrefs.length, blockedUnsafe: true });

    console.log(JSON.stringify({ ok: true, consoleErrors, report }, null, 2));
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
