import "@testing-library/jest-dom/vitest";
import { afterEach, beforeEach, vi } from "vitest";
import { cleanup } from "@testing-library/react";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}

Object.defineProperty(window.URL, "createObjectURL", {
  configurable: true,
  value: vi.fn(),
});

Object.defineProperty(window.URL, "revokeObjectURL", {
  configurable: true,
  value: vi.fn(),
});

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", ResizeObserverMock);
  vi.mocked(window.URL.createObjectURL).mockReturnValue("blob:preview");
  vi.mocked(window.URL.revokeObjectURL).mockImplementation(() => undefined);
});
