import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const weather = {
  latitude: -1.286389,
  longitude: 36.817223,
  timezone: "Africa/Nairobi",
  units: {
    temperature: "°C",
    windSpeed: "km/h",
    precipitation: "mm",
  },
  current: {
    time: "2026-06-15T10:00",
    temperature: 24.4,
    humidity: 61,
    precipitation: 0,
    weatherCode: 2,
    windSpeed: 12.3,
  },
  daily: Array.from({ length: 7 }, (_, index) => ({
    date: `2026-06-${String(15 + index).padStart(2, "0")}`,
    weatherCode: index === 1 ? 61 : 2,
    tempMax: 26 - index,
    tempMin: 15 - index / 2,
    precipitationSum: index,
  })),
  hourly: Array.from({ length: 24 }, (_, index) => ({
    time: `2026-06-${index < 14 ? "15" : "16"}T${String((10 + index) % 24).padStart(2, "0")}:00`,
    temperature: 24 + index / 10,
    precipitation: index / 10,
    weatherCode: 2,
  })),
};

const fixtureInsight = {
  summary: "Fixture advisory for browser verification.",
  recommendations: ["Clear drainage channels.", "Inspect crops after rain."],
  risk_level: "moderate",
  source: "fixture",
};

const farmResult = {
  estimated_tree_count: 42,
  canopy_health: { healthy_pct: 70, stressed_pct: 20, bare_pct: 10 },
  observations: ["Rows and healthy canopy are visible."],
  recommendations: ["Inspect the stressed edge."],
  suitable_crops: ["Coffee", "Banana"],
  source: "fixture",
};

async function installApiMocks(page: Page) {
  await page.route("**/api/weather?**", async (route) => {
    const imperial = route.request().url().includes("units=imperial");
    await route.fulfill({
      json: imperial
        ? {
            ...weather,
            units: {
              temperature: "°F",
              windSpeed: "mph",
              precipitation: "inch",
            },
            current: { ...weather.current, temperature: 75.9 },
          }
        : weather,
    });
  });

  await page.route("**/api/geocode?**", (route) =>
    route.fulfill({
      json: [
        {
          id: 1,
          name: "Nakuru",
          latitude: -0.3031,
          longitude: 36.08,
          country: "Kenya",
          countryCode: "KE",
          admin1: "Nakuru County",
        },
      ],
    }),
  );

  await page.route("**/api/insights", (route) =>
    route.fulfill({ json: fixtureInsight }),
  );

  await page.route("**/api/farm-analysis", (route) =>
    route.fulfill({ json: farmResult }),
  );
}

async function openApp(page: Page) {
  await installApiMocks(page);
  await page.goto("/");
  await expect(page.getByText("Fixture advisory for browser verification.")).toBeVisible();
}

test("loads weather, searches by keyboard, switches units and fully localizes", async ({
  page,
}) => {
  await openApp(page);
  await expect(page.getByText("24°C", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("My location", { exact: true })).toBeVisible();

  const search = page.getByRole("combobox", { name: "Search a town or city…" });
  await search.fill("Nakuru");
  await expect(page.getByRole("option", { name: /Nakuru/ })).toBeVisible();
  await search.press("ArrowDown");
  await search.press("Enter");
  await expect(
    page.getByText("Nakuru, Nakuru County, Kenya", { exact: true }),
  ).toBeVisible();

  await page.getByRole("button", { name: "°F" }).click();
  await expect(page.getByText("76°F", { exact: true }).first()).toBeVisible();

  await page.getByRole("button", { name: "SW" }).click();
  await expect(page.getByText("Taarifa za hali ya hewa kwa wakulima wa Kenya")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Ushauri wa Shamba wa AI" })).toBeVisible();
  await expect(page.getByText(/Data ya hali ya hewa kutoka/)).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "sw");
  await expect(page).toHaveTitle(/Taarifa za hali ya hewa/);
});

test("labels public fixture advisory", async ({ page }) => {
  await openApp(page);
  await expect(page.getByText("Sample AI data")).toBeVisible();
});

test("uploads and analyses a farm image and rejects invalid files", async ({ page }) => {
  await openApp(page);
  const fileInput = page.getByLabel("Choose a farm image");
  await fileInput.setInputFiles({
    name: "farm.png",
    mimeType: "image/png",
    buffer: Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00,
    ]),
  });
  await page.getByPlaceholder("e.g. Nakuru").fill("Nakuru");
  await page.getByPlaceholder("e.g. Maize, Coffee, Tea").last().fill("Coffee");
  await page.getByRole("button", { name: "Analyse image" }).click();
  await expect(page.getByText("42", { exact: true })).toBeVisible();
  await expect(page.getByText("Rows and healthy canopy are visible.")).toBeVisible();

  await fileInput.setInputFiles({
    name: "notes.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("not an image"),
  });
  await expect(
    page.getByText("Choose a JPEG, PNG, or WebP image up to 8 MB."),
  ).toBeVisible();
});

test("asks before IP lookup, supports accept and decline, and never calls it early", async ({
  page,
  context,
}) => {
  await context.clearPermissions();
  let ipCalls = 0;
  await page.route("https://ipapi.co/json/", async (route) => {
    ipCalls += 1;
    await route.fulfill({
      json: {
        latitude: -0.3031,
        longitude: 36.08,
        city: "Nakuru",
        country_name: "Kenya",
      },
    });
  });
  await installApiMocks(page);
  await page.goto("/");
  await expect(page.getByText("Use approximate location?")).toBeVisible();
  expect(ipCalls).toBe(0);
  await page.getByRole("button", { name: "Allow IP lookup" }).click();
  await expect(page.getByText("Nakuru, Kenya", { exact: true })).toBeVisible();
  expect(ipCalls).toBe(1);

  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.getByText("Use approximate location?")).toBeVisible();
  await page.getByRole("button", { name: "Use Nairobi" }).click();
  await expect(page.getByText("Nairobi, Kenya", { exact: true })).toBeVisible();
  expect(ipCalls).toBe(1);
});

test("has no serious accessibility violations, console errors, or horizontal overflow", async ({
  page,
}) => {
  const consoleErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  await openApp(page);

  const accessibility = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa"])
    .analyze();
  expect(
    accessibility.violations.filter((violation) =>
      ["serious", "critical"].includes(violation.impact ?? ""),
    ),
  ).toEqual([]);

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
  expect(consoleErrors).toEqual([]);
});
