import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import { EffectsRack } from "@/app/_components/EffectsRack";
import { getMasterEffects } from "@/audio/audioEngine";
import { getMachineEffectChain } from "@/audio/effects/machineEffects";

jest.mock("@/audio/audioEngine", () => {
  // The chain spies live at chain level (matching EffectChain's real API); the
  // per-slot objects exist only so `chain.slots.length` reports the right size.
  const makeChain = (n: number) => ({
    slots: Array.from({ length: n }, () => ({})),
    setSlotEffect: jest.fn(),
    setSlotBypass: jest.fn(),
    updateSlotParams: jest.fn(),
  });
  const master = makeChain(4);
  const machines = new Map<string, ReturnType<typeof makeChain>>();
  return {
    getMasterEffects: () => master,
    getMachineEffectChain: (type: string) => {
      if (!machines.has(type)) machines.set(type, makeChain(2));
      return machines.get(type)!;
    },
    getMachineMeter: jest.fn(),
    getMasterInput: jest.fn(),
  };
});

const pack = {
  format: "synthwave.effectpresets",
  version: 1,
  presets: [
    {
      name: "Test Glue",
      target: "master",
      slots: [
        { type: "compressor", bypass: false, params: { threshold: -16, ratio: 3.5, attack: 0.02, release: 0.25 } },
        { type: null, bypass: true, params: {} },
        { type: null, bypass: true, params: {} },
        { type: null, bypass: true, params: {} },
      ],
    },
    {
      name: "Broken Slots",
      target: "master",
      slots: [{ type: "reverb", bypass: false, params: {} }],
    },
  ],
};

async function importPack(payload: unknown) {
  const file = new File([JSON.stringify(payload)], "pack.json", { type: "application/json" });
  const input = screen.getByLabelText("Preset pack file") as HTMLInputElement;
  Object.defineProperty(input, "files", { value: [file] });
  fireEvent.change(input);
}

describe("EffectsRack preset packs", () => {
  it("imports a pack and exposes its presets", async () => {
    render(<EffectsRack />);
    await importPack(pack);
    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent("Loaded 2 presets.");
    });
    expect(screen.getByRole("option", { name: "Test Glue (master)" })).toBeInTheDocument();
  });

  it("applies a preset straight into the live master chain", async () => {
    render(<EffectsRack />);
    await importPack(pack);
    await waitFor(() => expect(screen.getByRole("option", { name: "Test Glue (master)" })).toBeInTheDocument());

    fireEvent.change(screen.getByLabelText("Load preset"), { target: { value: "Test Glue" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));

    const chain = getMasterEffects();
    expect(chain.setSlotEffect).toHaveBeenCalledWith(0, "compressor");
    expect(chain.updateSlotParams).toHaveBeenCalledWith(
      0,
      expect.objectContaining({ threshold: -16 }),
    );
    expect(chain.slots).toHaveLength(4);
    expect(screen.getByRole("status")).toHaveTextContent('Applied "Test Glue" to Master.');
  });

  it("refuses a preset whose slot count does not match the target chain", async () => {
    render(<EffectsRack />);
    await importPack(pack);
    await waitFor(() => expect(screen.getByRole("option", { name: "Broken Slots (master)" })).toBeInTheDocument());

    fireEvent.change(screen.getByLabelText("Load preset"), { target: { value: "Broken Slots" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));

    expect(screen.getByRole("status")).toHaveTextContent("expects a different count");
  });

  it("reports a file that is not a preset pack", async () => {
    render(<EffectsRack />);
    await importPack({ hello: "world" });
    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent("No presets found");
    });
  });
});

// sanity: the machine chain helper used by the mock stays reachable
expect(getMachineEffectChain("beatbox").slots).toHaveLength(2);
