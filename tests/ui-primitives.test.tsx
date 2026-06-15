import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const sonnerMock = vi.hoisted(() => vi.fn());
vi.mock("sonner", () => ({
  Toaster: (props: unknown) => {
    sonnerMock(props);
    return <div data-testid="toaster" />;
  },
}));

import { Badge, badgeVariants } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Toaster } from "@/components/ui/sonner";

describe("shared UI primitives", () => {
  it("renders cards in both sizes", () => {
    const { rerender } = render(
      <Card>
        <CardHeader>
          <CardTitle>Title</CardTitle>
        </CardHeader>
        <CardContent>Content</CardContent>
      </Card>,
    );
    expect(screen.getByRole("heading", { name: "Title" })).toBeInTheDocument();
    expect(screen.getByText("Content")).toBeInTheDocument();
    expect(screen.getByText("Content").closest("[data-slot=card]")).toHaveAttribute(
      "data-size",
      "default",
    );

    rerender(<Card size="sm" className="custom">Small</Card>);
    expect(screen.getByText("Small")).toHaveAttribute("data-size", "sm");
    expect(screen.getByText("Small")).toHaveClass("custom");
  });

  it("renders input, skeleton, badge, and button variants", () => {
    render(
      <>
        <Input aria-label="Name" type="text" className="input-custom" />
        <Skeleton data-testid="skeleton" className="skeleton-custom" />
        <Badge>Default</Badge>
        <Badge variant="secondary" className="badge-custom">
          Secondary
        </Badge>
        <Button>Default button</Button>
        <Button variant="outline" size="icon" aria-label="Icon button">
          I
        </Button>
      </>,
    );
    expect(screen.getByLabelText("Name")).toHaveClass("input-custom");
    expect(screen.getByTestId("skeleton")).toHaveClass("skeleton-custom");
    expect(screen.getByText("Secondary")).toHaveClass("badge-custom");
    expect(screen.getByRole("button", { name: "Default button" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Icon button" })).toBeInTheDocument();
  });

  it("generates every retained badge and button style", () => {
    for (const variant of [
      "default",
      "secondary",
      "destructive",
      "outline",
      "ghost",
      "link",
    ] as const) {
      expect(badgeVariants({ variant })).toContain("inline-flex");
    }
    for (const variant of [
      "default",
      "outline",
      "secondary",
      "ghost",
      "destructive",
      "link",
    ] as const) {
      for (const size of [
        "default",
        "xs",
        "sm",
        "lg",
        "icon",
        "icon-xs",
        "icon-sm",
        "icon-lg",
      ] as const) {
        expect(buttonVariants({ variant, size })).toContain("inline-flex");
      }
    }
  });

  it("configures the system-themed toaster and allows overrides", () => {
    render(<Toaster position="bottom-right" />);
    expect(screen.getByTestId("toaster")).toBeInTheDocument();
    expect(sonnerMock).toHaveBeenCalledWith(
      expect.objectContaining({
        theme: "system",
        position: "bottom-right",
        icons: expect.objectContaining({
          success: expect.anything(),
          info: expect.anything(),
          warning: expect.anything(),
          error: expect.anything(),
          loading: expect.anything(),
        }),
      }),
    );
  });
});

