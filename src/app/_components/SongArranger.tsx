"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import * as Tone from "tone";

import { initAudioEngine } from "@/audio/audioEngine";
import type { PatternSlot } from "@/store/useSequencerStore";
import { useSequencerStore } from "@/store/useSequencerStore";
import type { SequencerPattern } from "@/store/useSequencerStore";
import { useSongStore } from "@/store/useSongStore";
import type { SongBlock } from "@/store/useSongStore";

const STORAGE_KEY = "synthwave.song.arrangement";
const BAR_WIDTH = 48;
const SLOT_OPTIONS: PatternSlot[] = ["A", "B", "C", "D"];

const SONG_FILE_VERSION = 1;

/**
 * A song file carries the arrangement *and* the patterns it references, so it
 * is portable on its own: importing it on a fresh browser reproduces the tune
 * without the recipient hunting for matching patterns.
 */
type SongFile = {
  format: "synthwave.song";
  version: number;
  name?: string;
  exportedAt?: string;
  blocks: SongBlock[];
  slots: Record<PatternSlot, SequencerPattern | null>;
};

function isBlockList(value: unknown): value is SongBlock[] {
  return (
    Array.isArray(value) &&
    value.every(
      (block) =>
        block &&
        typeof block === "object" &&
        typeof (block as SongBlock).id === "string" &&
        SLOT_OPTIONS.includes((block as SongBlock).slot) &&
        typeof (block as SongBlock).bars === "number",
    )
  );
}

const SLOT_COLORS: Record<PatternSlot, string> = {
  A: "bg-cyan-500/40 border-cyan-300/70",
  B: "bg-emerald-500/40 border-emerald-300/70",
  C: "bg-amber-500/40 border-amber-300/70",
  D: "bg-violet-500/40 border-violet-300/70",
};

function loadSongModeFromStorage() {
  if (typeof window === "undefined") return true;
  const raw = window.localStorage.getItem(STORAGE_KEY);
  if (!raw) return true;
  try {
    const parsed = JSON.parse(raw) as { songMode?: boolean };
    return typeof parsed.songMode === "boolean" ? parsed.songMode : true;
  } catch {
    return true;
  }
}

export function SongArranger() {
  const { blocks, addBlock, removeBlock, moveBlock, setBlockBars, setBlockName, setBlocks } =
    useSongStore();
  const { slots, setSlot, setSlots, loadPattern } = useSequencerStore();
  const [selectedSlot, setSelectedSlot] = useState<PatternSlot>("A");
  const [bars, setBars] = useState(4);
  const [songMode, setSongMode] = useState(() => loadSongModeFromStorage());
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [songName, setSongName] = useState("SynthWave Song");
  const [songMessage, setSongMessage] = useState("");
  const songFileRef = useRef<HTMLInputElement>(null);
  const scheduleIdsRef = useRef<number[]>([]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw) as { blocks?: typeof blocks; songMode?: boolean };
      if (Array.isArray(parsed.blocks)) {
        setBlocks(parsed.blocks);
      }
    } catch {
      // ignore parse errors
    }
  }, [setBlocks]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const payload = { blocks, songMode };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  }, [blocks, songMode]);

  useEffect(() => {
    scheduleIdsRef.current.forEach((id) => Tone.Transport.clear(id));
    scheduleIdsRef.current = [];

    if (!songMode) return;

    let cursorBars = 0;
    blocks.forEach((block) => {
      const startBars = cursorBars;
      const time = `${startBars}:0:0`;
      const id = Tone.Transport.scheduleOnce(() => {
        const pattern = slots[block.slot];
        if (!pattern) return;
        setSlot(block.slot);
        loadPattern(pattern);
      }, time);
      scheduleIdsRef.current.push(id);
      cursorBars += block.bars;
    });

    return () => {
      scheduleIdsRef.current.forEach((id) => Tone.Transport.clear(id));
      scheduleIdsRef.current = [];
    };
  }, [blocks, slots, songMode, setSlot, loadPattern]);

  const totalBars = useMemo(() => blocks.reduce((sum, block) => sum + block.bars, 0), [blocks]);

  const handleAdd = async () => {
    await initAudioEngine();
    addBlock(selectedSlot, bars);
  };

  const handleExportSong = () => {
    if (typeof window === "undefined") return;
    const payload: SongFile = {
      format: "synthwave.song",
      version: SONG_FILE_VERSION,
      name: songName || "SynthWave Song",
      exportedAt: new Date().toISOString(),
      blocks,
      slots,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${(songName || "synthwave-song").replace(/[^a-z0-9._-]+/gi, "-").toLowerCase()}.song.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    setSongMessage(`Exported ${blocks.length} blocks and ${SLOT_OPTIONS.filter((slot) => slots[slot]).length} patterns.`);
  };

  const handleImportSong = async (file: File) => {
    try {
      const parsed = JSON.parse(await file.text()) as Partial<SongFile>;
      if (!isBlockList(parsed.blocks)) {
        setSongMessage("That is not a SynthWave song file (no usable blocks).");
        return;
      }
      const incomingSlots = (parsed.slots ?? {}) as Record<string, SequencerPattern | null>;
      const applied: PatternSlot[] = [];
      const nextSlots = { ...slots };
      SLOT_OPTIONS.forEach((slot) => {
        const pattern = incomingSlots[slot];
        if (pattern && Array.isArray(pattern.grid) && pattern.grid.length > 0) {
          nextSlots[slot] = { ...pattern, name: pattern.name ?? `Slot ${slot}` };
          applied.push(slot);
        }
      });
      setSlots(nextSlots);
      setBlocks(parsed.blocks);
      if (typeof parsed.name === "string" && parsed.name) setSongName(parsed.name);
      const missing = parsed.blocks
        .map((block) => block.slot)
        .filter((slot, index, all) => all.indexOf(slot) === index)
        .filter((slot) => !applied.includes(slot));
      setSongMessage(
        missing.length > 0
          ? `Imported. Slots ${missing.join(", ")} are empty in this file, so those blocks will be silent.`
          : `Imported ${parsed.blocks.length} blocks and ${applied.length} patterns.`,
      );
    } catch {
      setSongMessage("That file is not valid JSON.");
    }
  };

  const handleJumpToStart = () => {
    Tone.Transport.position = "0:0:0";
  };

  const handleDragStart = (id: string) => (event: React.DragEvent<HTMLDivElement>) => {
    setDraggingId(id);
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", id);
  };

  const handleDragOver = (id: string) => (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (draggingId && draggingId !== id) {
      event.dataTransfer.dropEffect = "move";
    }
  };

  const handleDrop = (id: string) => (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    const sourceId = draggingId ?? event.dataTransfer.getData("text/plain");
    if (sourceId && sourceId !== id) {
      moveBlock(sourceId, id);
    }
    setDraggingId(null);
  };

  const handleDragEnd = () => {
    setDraggingId(null);
  };

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 shadow-lg">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-[0.3em] text-slate-500">Song Mode</p>
            <h2 className="text-xl font-semibold text-slate-100">Song Arranger</h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSongMode((value) => !value)}
              className={
                "rounded-full border px-4 py-2 text-[10px] font-semibold uppercase tracking-[0.2em] transition " +
                (songMode
                  ? "border-emerald-400 text-emerald-200"
                  : "border-slate-700 text-slate-300 hover:border-emerald-300")
              }
            >
              {songMode ? "Song Mode On" : "Song Mode Off"}
            </button>
            <button
              type="button"
              onClick={handleJumpToStart}
              className="rounded-full border border-slate-700 px-4 py-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-200 transition hover:border-cyan-400"
            >
              Jump to Start
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-800 bg-slate-950/50 p-3">
          <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-500">
            Song File
          </span>
          <input
            value={songName}
            onChange={(event) => setSongName(event.target.value)}
            placeholder="Song name"
            className="min-w-[10rem] flex-1 rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-200"
            aria-label="Song name"
          />
          <button
            type="button"
            onClick={handleExportSong}
            className="rounded-full border border-slate-700 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-200 transition hover:border-emerald-400"
          >
            Export Song
          </button>
          <button
            type="button"
            onClick={() => songFileRef.current?.click()}
            className="rounded-full border border-slate-700 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-200 transition hover:border-cyan-400"
          >
            Import Song
          </button>
          <input
            ref={songFileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void handleImportSong(file);
              event.target.value = "";
            }}
          />
          {songMessage && (
            <p className="w-full text-xs text-slate-400" role="status">
              {songMessage}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
          <span className="uppercase tracking-[0.2em]">Add Block</span>
          <select
            value={selectedSlot}
            onChange={(event) => setSelectedSlot(event.target.value as PatternSlot)}
            className="rounded-full border border-slate-700 bg-slate-950 px-3 py-1 text-xs font-semibold text-slate-200"
          >
            {SLOT_OPTIONS.map((slot) => (
              <option key={slot} value={slot}>
                Slot {slot}
              </option>
            ))}
          </select>
          <label className="flex items-center gap-2">
            Bars
            <input
              type="number"
              min={1}
              max={32}
              value={bars}
              onChange={(event) => setBars(Number(event.target.value))}
              className="w-16 rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-200"
            />
          </label>
          <button
            type="button"
            onClick={handleAdd}
            className="rounded-full bg-cyan-500 px-4 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-slate-950 transition hover:bg-cyan-400"
          >
            Add
          </button>
          <span className="text-xs text-slate-500">Total: {totalBars} bars</span>
        </div>

        <div className="theme-scrollbar overflow-x-auto rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
          <div
            className="relative flex min-h-[120px] items-center gap-3"
            style={{
              minWidth: Math.max(480, totalBars * BAR_WIDTH),
              backgroundImage:
                "linear-gradient(to right, rgba(242,169,59,0.12) 1px, transparent 1px)",
              backgroundSize: `${BAR_WIDTH}px 100%`,
            }}
          >
            {blocks.length === 0 ? (
              <div className="text-sm text-slate-500">No blocks yet. Add a pattern block to start.</div>
            ) : (
              blocks.map((block) => (
                <div
                  key={block.id}
                  draggable
                  onDragStart={handleDragStart(block.id)}
                  onDragOver={handleDragOver(block.id)}
                  onDrop={handleDrop(block.id)}
                  onDragEnd={handleDragEnd}
                  className={
                    "group relative flex h-20 flex-col justify-between rounded-xl border px-3 py-2 text-xs text-slate-100 shadow-sm transition " +
                    (draggingId === block.id ? "opacity-70" : "") +
                    SLOT_COLORS[block.slot]
                  }
                  style={{ width: block.bars * BAR_WIDTH }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <input
                      value={block.name ?? `Slot ${block.slot}`}
                      onChange={(event) => setBlockName(block.id, event.target.value)}
                      className="w-full bg-transparent text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-100"
                    />
                    <span className="rounded-full bg-slate-900/50 px-2 py-0.5 text-[10px] font-semibold">
                      {block.slot}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[10px] text-slate-200">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setBlockBars(block.id, block.bars - 1)}
                        className="rounded-full border border-slate-900/60 px-2 py-0.5"
                      >
                        -
                      </button>
                      <span>{block.bars} bars</span>
                      <button
                        type="button"
                        onClick={() => setBlockBars(block.id, block.bars + 1)}
                        className="rounded-full border border-slate-900/60 px-2 py-0.5"
                      >
                        +
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeBlock(block.id)}
                      className="rounded-full border border-slate-900/60 px-2 py-0.5"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
