import { act, render, renderHook, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  SettingsProvider,
  useSettings,
  type LocationState,
} from "@/context/SettingsContext";

function wrapper({ children }: { children: React.ReactNode }) {
  return <SettingsProvider>{children}</SettingsProvider>;
}

function Consumer() {
  const settings = useSettings();
  return (
    <div>
      <span data-testid="state">
        {settings.lang}:{settings.units}:{settings.location?.label ?? "none"}:
        {String(settings.ready)}
      </span>
      <button onClick={() => settings.setLang("sw")}>lang</button>
      <button onClick={() => settings.setUnits("imperial")}>units</button>
      <button
        onClick={() =>
          settings.setLocation({ lat: -1.2, lon: 36.8, label: "Nairobi" })
        }
      >
        location
      </button>
    </div>
  );
}

function createStorage(): Storage {
  const values = new Map<string, string>();
  return {
    get length() {
      return values.size;
    },
    clear: vi.fn(() => values.clear()),
    getItem: vi.fn((key: string) => values.get(key) ?? null),
    key: vi.fn((index: number) => [...values.keys()][index] ?? null),
    removeItem: vi.fn((key: string) => values.delete(key)),
    setItem: vi.fn((key: string, value: string) => values.set(key, value)),
  };
}

describe("SettingsProvider", () => {
  let localStore: Storage;

  beforeEach(() => {
    localStore = createStorage();
    vi.stubGlobal("localStorage", localStore);
    document.documentElement.lang = "en";
    document.title = "";
    document.head.innerHTML = '<meta name="description" content="">';
  });

  it("hydrates valid persisted preferences", async () => {
    const location: LocationState = { lat: 1, lon: 2, label: "Saved" };
    localStorage.setItem(
      "agriweather:settings",
      JSON.stringify({ lang: "sw", units: "imperial", location }),
    );
    render(
      <SettingsProvider>
        <Consumer />
      </SettingsProvider>,
    );

    await waitFor(() =>
      expect(screen.getByTestId("state")).toHaveTextContent(
        "sw:imperial:Saved:true",
      ),
    );
    expect(document.documentElement.lang).toBe("sw");
    expect(document.title).toContain("Taarifa");
    expect(document.querySelector('meta[name="description"]')).toHaveAttribute(
      "content",
      expect.stringContaining("Dashibodi"),
    );
  });

  it("ignores corrupt and schema-invalid storage", async () => {
    localStorage.setItem("agriweather:settings", "{");
    const { unmount } = render(
      <SettingsProvider>
        <Consumer />
      </SettingsProvider>,
    );
    await waitFor(() =>
      expect(screen.getByTestId("state")).toHaveTextContent(
        "en:metric:none:true",
      ),
    );
    unmount();

    localStorage.setItem(
      "agriweather:settings",
      JSON.stringify({
        lang: "fr",
        units: "kelvin",
        location: { lat: 999, lon: 2, label: "" },
      }),
    );
    render(
      <SettingsProvider>
        <Consumer />
      </SettingsProvider>,
    );
    await waitFor(() =>
      expect(screen.getByTestId("state")).toHaveTextContent(
        "en:metric:none:true",
      ),
    );
  });

  it("accepts a schema-valid empty settings object", async () => {
    localStorage.setItem("agriweather:settings", "{}");
    render(
      <SettingsProvider>
        <Consumer />
      </SettingsProvider>,
    );
    await waitFor(() =>
      expect(screen.getByTestId("state")).toHaveTextContent(
        "en:metric:none:true",
      ),
    );
  });

  it("updates, persists, and localizes metadata", async () => {
    const user = userEvent.setup();
    render(
      <SettingsProvider>
        <Consumer />
      </SettingsProvider>,
    );
    await screen.findByText(/en:metric:none:true/);

    await user.click(screen.getByRole("button", { name: "lang" }));
    await user.click(screen.getByRole("button", { name: "units" }));
    await user.click(screen.getByRole("button", { name: "location" }));

    await waitFor(() => {
      const saved = JSON.parse(
        localStorage.getItem("agriweather:settings") ?? "{}",
      );
      expect(saved).toMatchObject({
        lang: "sw",
        units: "imperial",
        location: { label: "Nairobi" },
      });
    });
  });

  it("continues when browser storage is unavailable and meta is absent", async () => {
    document.head.innerHTML = "";
    const localGet = vi.mocked(localStore.getItem).mockImplementationOnce(() => {
      throw new Error("blocked");
    });
    const localSet = vi.mocked(localStore.setItem).mockImplementation(() => {
      throw new Error("blocked");
    });

    const { result } = renderHook(() => useSettings(), { wrapper });
    await waitFor(() => expect(result.current.ready).toBe(true));

    act(() => result.current.setLang("sw"));
    expect(result.current.lang).toBe("sw");

    localGet.mockRestore();
    localSet.mockRestore();
  });

  it("throws when consumed outside its provider", () => {
    expect(() => renderHook(() => useSettings())).toThrow(
      "useSettings must be used within SettingsProvider",
    );
  });
});
