import { render, screen, fireEvent, waitFor } from "@testing-library/react";

import { SongArranger } from "@/app/_components/SongArranger";
import { SEQUENCER_NOTES, useSequencerStore } from "@/store/useSequencerStore";
import { useSongStore } from "@/store/useSongStore";

const ROWS = SEQUENCER_NOTES.length;
const STEPS = 16;

const matrix = (v: number) =>
  Array.from({ length: ROWS }, () => Array.from({ length: STEPS }, () => v));

function pattern(name: string) {
  return {
    name,
    steps: STEPS,
    resolution: "16n" as const,
    grid: matrix(0),
    probability: matrix(1),
    gate: matrix(1),
    ratchet: matrix(1),
    tags: [] as string[],
  };
}

function exportPayload() {
  let captured: Blob | null = null;
  const originalCreate = URL.createObjectURL;
  (URL as unknown as { createObjectURL: (blob: Blob) => string }).createObjectURL = (blob: Blob) => {
    captured = blob;
    return "blob:mock";
  };
  (URL as unknown as { revokeObjectURL: (url: string) => void }).revokeObjectURL = () => {};
  return {
    restore: () => {
      (URL as unknown as { createObjectURL: unknown }).createObjectURL = originalCreate;
    },
    get: () => captured,
  };
}

describe("SongArranger song files", () => {
  beforeEach(() => {
    useSongStore.setState({ blocks: [] });
    useSequencerStore.setState({
      slots: { A: pattern("A"), B: null, C: null, D: null },
    });
  });

  it("exports a song file carrying both blocks and slot patterns", async () => {
    useSongStore.setState({
      blocks: [
        { id: "b1", slot: "A", bars: 2, name: "Intro" },
        { id: "b2", slot: "A", bars: 4, name: "Main" },
      ],
    });
    render(<SongArranger />);

    const hook = exportPayload();
    fireEvent.click(screen.getByRole("button", { name: "Export Song" }));
    hook.restore();

    const text = await (hook.get() as Blob).text();
    const parsed = JSON.parse(text);
    expect(parsed.format).toBe("synthwave.song");
    expect(parsed.blocks).toHaveLength(2);
    expect(parsed.slots.A.grid).toHaveLength(ROWS);
    expect(parsed.slots.B).toBeNull();
  });

  it("imports blocks and restores the slots they reference", async () => {
    useSongStore.setState({ blocks: [] });
    useSequencerStore.setState({ slots: { A: null, B: null, C: null, D: null } });
    render(<SongArranger />);

    const file = new File(
      [
        JSON.stringify({
          format: "synthwave.song",
          version: 1,
          name: "Test Song",
          blocks: [
            { id: "x1", slot: "A", bars: 4, name: "A part" },
            { id: "x2", slot: "C", bars: 4, name: "C part" },
          ],
          slots: { A: pattern("A"), C: pattern("C") },
        }),
      ],
      "test.song.json",
      { type: "application/json" },
    );

    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    Object.defineProperty(input, "files", { value: [file] });
    fireEvent.change(input);

    // Blocks and slots are both applied in the same handler, but `setBlocks`
    // can flush before `setSlots` lands — wait on the slots, not on the blocks.
    await waitFor(() => {
      expect(useSongStore.getState().blocks).toHaveLength(2);
      expect(useSequencerStore.getState().slots.A).not.toBeNull();
      expect(useSequencerStore.getState().slots.C).not.toBeNull();
    });
  });

  it("reports which slots a song file leaves empty", async () => {
    useSongStore.setState({ blocks: [] });
    useSequencerStore.setState({ slots: { A: null, B: null, C: null, D: null } });
    render(<SongArranger />);

    const file = new File(
      [
        JSON.stringify({
          format: "synthwave.song",
          version: 1,
          blocks: [{ id: "y1", slot: "B", bars: 4, name: "B part" }],
          slots: {},
        }),
      ],
      "empty.json",
      { type: "application/json" },
    );

    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    Object.defineProperty(input, "files", { value: [file] });
    fireEvent.change(input);

    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toContain("B");
    });
  });

  it("rejects a file that is not a song", async () => {
    useSongStore.setState({ blocks: [] });
    render(<SongArranger />);

    const file = new File([JSON.stringify({ hello: "world" })], "nope.json", {
      type: "application/json",
    });

    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    Object.defineProperty(input, "files", { value: [file] });
    fireEvent.change(input);

    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toContain("not a SynthWave song file");
    });
  });
});
