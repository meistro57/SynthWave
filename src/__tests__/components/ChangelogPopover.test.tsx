import { fireEvent, render, screen } from "@testing-library/react";

import { DashboardLayout } from "@/app/_components/DashboardLayout";

// The surrounding audio cards can't render under the Tone mock; this suite is
// only about the header's changelog popover.
jest.mock("@/app/_components/TempoDisplay", () => ({
  TempoDisplay: () => <div data-testid="tempo-display" />,
}));
jest.mock("@/app/_components/TransportControls", () => ({
  TransportControls: () => <div data-testid="transport-controls" />,
}));
jest.mock("@/app/_components/MasterMeter", () => ({
  MasterMeter: () => <div data-testid="master-meter" />,
}));
import { CHANGELOG } from "@/lib/changelog";
import { SYNTHWAVE_VERSION } from "@/lib/version";

describe("version badge changelog", () => {
  it("is closed until the badge is clicked", () => {
    render(<DashboardLayout />);
    expect(screen.queryByRole("dialog", { name: "Changelog" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: `v${SYNTHWAVE_VERSION}` }));

    const dialog = screen.getByRole("dialog", { name: "Changelog" });
    expect(dialog).toBeInTheDocument();
    expect(dialog.textContent).toContain(CHANGELOG[0].title);
    CHANGELOG[0].notes.forEach((note) => {
      expect(dialog.textContent).toContain(note.slice(0, 24));
    });
  });

  it("closes on Escape", () => {
    render(<DashboardLayout />);
    fireEvent.click(screen.getByRole("button", { name: `v${SYNTHWAVE_VERSION}` }));
    expect(screen.getByRole("dialog", { name: "Changelog" })).toBeInTheDocument();

    fireEvent.keyDown(document, { key: "Escape" });

    expect(screen.queryByRole("dialog", { name: "Changelog" })).not.toBeInTheDocument();
  });

  it("marks the badge as expanded while open", () => {
    render(<DashboardLayout />);
    const badge = screen.getByRole("button", { name: `v${SYNTHWAVE_VERSION}` });
    expect(badge).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(badge);

    expect(badge).toHaveAttribute("aria-expanded", "true");
  });
});
