"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as Tone from "tone";

import { triggerBassLine } from "@/audio/instruments/bassLine";
import { triggerFMSynth } from "@/audio/instruments/fmSynth";
import { triggerPCMSynth } from "@/audio/instruments/pcmSynth";
import { setSubSynthPan, triggerSubSynth } from "@/audio/instruments/subSynth";
import { useMachineTargetStore } from "@/store/useMachineTargetStore";
import { usePianoRollStore, type PianoRollNote } from "@/store/usePianoRollStore";
import { useTransportStore } from "@/store/useTransportStore";

const STORAGE_KEY = "synthwave.pianoroll.notes";
const CELL_W = 28;
const CELL_H = 16;
const KEY_W = 64;
const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

function midiToName(pitch: number) {
  const name = NOTE_NAMES[((pitch % 12) + 12) % 12];
  const octave = Math.floor(pitch / 12) - 1;
  return name + octave;
}

function isBlackKey(pitch: number) {
  return NOTE_NAMES[((pitch % 12) + 12) % 12].indexOf("#") !== -1;
}

type DragState = {
  id: string;
  mode: "move" | "resize";
  startX: number;
  startY: number;
  originStart: number;
  originPitch: number;
  originDuration: number;
} | null;

export function PianoRoll() {
  const notes = usePianoRollStore((s) => s.notes);
  const length = usePianoRollStore((s) => s.length);
  const lowestPitch = usePianoRollStore((s) => s.lowestPitch);
  const highestPitch = usePianoRollStore((s) => s.highestPitch);
  const addNote = usePianoRollStore((s) => s.addNote);
  const removeNote = usePianoRollStore((s) => s.removeNote);
  const moveNote = usePianoRollStore((s) => s.moveNote);
  const resizeNote = usePianoRollStore((s) => s.resizeNote);
  const setNotes = usePianoRollStore((s) => s.setNotes);

  const bpm = useTransportStore((s) => s.bpm);
  const isPlaying = useTransportStore((s) => s.isPlaying);
  const target = useMachineTargetStore((s) => s.target);

  const [selected, setSelected] = useState<string | null>(null);
  const [snap, setSnap] = useState(1);
  const dragRef = useRef<DragState>(null);
  const scheduleIdRef = useRef<number | null>(null);

  const rows = useMemo(() => {
    const out: number[] = [];
    for (let p = highestPitch; p >= lowestPitch; p -= 1) out.push(p);
    return out;
  }, [lowestPitch, highestPitch]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw) as PianoRollNote[];
      if (Array.isArray(parsed)) setNotes(parsed);
    } catch {
      /* ignore */
    }
  }, [setNotes]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(notes));
  }, [notes]);

  useEffect(() => {
    if (scheduleIdRef.current !== null) {
      Tone.Transport.clear(scheduleIdRef.current);
      scheduleIdRef.current = null;
    }
    if (!isPlaying) return;

    const stepSeconds = Tone.Time("16n").toSeconds();

    scheduleIdRef.current = Tone.Transport.scheduleRepeat((time) => {
      const step = Math.floor(Tone.Transport.ticks / Tone.Transport.PPQ / 0.25) % length;
      for (let i = 0; i < notes.length; i += 1) {
        const note = notes[i];
        if (note.start !== step) continue;
        const dur = Math.max(0.03, note.duration * stepSeconds);
        const freq = Tone.Frequency(note.pitch, "midi").toNote();
        if (target === "subsynth") {
          setSubSynthPan(0);
          triggerSubSynth(freq, dur, time, note.velocity);
        } else if (target === "pcmsynth") {
          triggerPCMSynth(freq, dur, time, note.velocity);
        } else if (target === "fmsynth") {
          triggerFMSynth(freq, dur, time, note.velocity);
        } else if (target === "bassline") {
          triggerBassLine(freq, dur, time, note.velocity, false, false);
        }
      }
    }, "16n");

    return () => {
      if (scheduleIdRef.current !== null) {
        Tone.Transport.clear(scheduleIdRef.current);
        scheduleIdRef.current = null;
      }
    };
  }, [isPlaying, notes, length, target]);

  useEffect(() => {
    Tone.Transport.bpm.value = bpm;
  }, [bpm]);

  const onPointerMove = useCallback(
    (e: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag) return;
      const dx = Math.round((e.clientX - drag.startX) / CELL_W);
      const dy = Math.round((e.clientY - drag.startY) / CELL_H);
      if (drag.mode === "move") {
        moveNote(drag.id, Math.max(0, drag.originStart + dx * snap), drag.originPitch - dy);
      } else {
        resizeNote(drag.id, Math.max(snap, drag.originDuration + dx * snap));
      }
    },
    [moveNote, resizeNote, snap],
  );

  // A pointer listener must be removed by the exact reference that added it. The
  // original version declared endDrag inside its own useCallback and named itself in
  // the deps, so the closure captured its own first identity: after a parameter
  // change each drag attached a new pointerup handler and removed one that was never
  // attached, leaking a listener per drag.
  //
  // Fix is structural, not a patch: the pointerup handler is stored in a ref and never
  // names itself, so endDrag is a plain function whose identity does not matter.
  const pointerUpRef = useRef<((e: PointerEvent) => void) | null>(null);

  const endDrag = useCallback(() => {
    dragRef.current = null;
    window.removeEventListener("pointermove", onPointerMove);
    if (pointerUpRef.current) {
      window.removeEventListener("pointerup", pointerUpRef.current);
      pointerUpRef.current = null;
    }
  }, [onPointerMove]);

  useEffect(() => {
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      if (pointerUpRef.current) {
        window.removeEventListener("pointerup", pointerUpRef.current);
        pointerUpRef.current = null;
      }
    };
  }, [onPointerMove, endDrag]);

  const startDrag = (e: React.PointerEvent, note: PianoRollNote, mode: "move" | "resize") => {
    e.stopPropagation();
    e.preventDefault();
    setSelected(note.id);
    dragRef.current = {
      id: note.id,
      mode,
      startX: e.clientX,
      startY: e.clientY,
      originStart: note.start,
      originPitch: note.pitch,
      originDuration: note.duration,
    };
    window.addEventListener("pointermove", onPointerMove);
    const onPointerUp = () => {
      endDrag();
    };
    pointerUpRef.current = onPointerUp;
    window.addEventListener("pointerup", onPointerUp);
  };

  const handleGridClick = (e: React.MouseEvent, pitch: number) => {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const x = e.clientX - rect.left;
    const step = Math.max(0, Math.min(length - 1, Math.floor(x / CELL_W)));
    addNote({ pitch, start: step, duration: snap * 2, velocity: 0.8 });
  };

  const gridWidth = length * CELL_W;

  return (
    <div className="flex h-full min-h-0 flex-col gap-2 p-2 text-xs">
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded bg-slate-800 px-2 py-1 font-mono text-[11px] text-cyan-300">
          {notes.length} notes
        </span>
        <span className="rounded bg-slate-800 px-2 py-1 text-[11px] text-slate-300">
          target: {target}
        </span>
        <label className="flex items-center gap-1 text-[11px] text-slate-400">
          snap
          <select
            value={snap}
            onChange={(e) => setSnap(Number(e.target.value))}
            className="rounded bg-slate-800 px-1 py-0.5 text-slate-200"
          >
            <option value={1}>1/16</option>
            <option value={2}>1/8</option>
            <option value={4}>1/4</option>
          </select>
        </label>
        <button
          type="button"
          className="rounded bg-slate-800 px-2 py-1 text-slate-300 hover:bg-slate-700"
          onClick={() => {
            if (selected) removeNote(selected);
          }}
        >
          delete
        </button>
        <button
          type="button"
          className="rounded bg-slate-800 px-2 py-1 text-slate-300 hover:bg-slate-700"
          onClick={() => usePianoRollStore.getState().clear()}
        >
          clear
        </button>
      </div>

      <div className="relative min-h-0 flex-1 overflow-auto rounded border border-slate-800">
        <div className="relative" style={{ width: KEY_W + gridWidth, height: rows.length * CELL_H }}>
          <div className="sticky left-0 z-20 float-left" style={{ width: KEY_W }}>
            {rows.map((pitch) => (
              <div
                key={pitch}
                className={
                  "flex items-center justify-end pr-1 font-mono text-[9px] " +
                  (isBlackKey(pitch) ? "bg-slate-950 text-slate-500" : "bg-slate-800 text-slate-300")
                }
                style={{ height: CELL_H }}
              >
                {pitch % 12 === 0 ? midiToName(pitch) : ""}
              </div>
            ))}
          </div>

          <div className="absolute top-0" style={{ left: KEY_W, width: gridWidth, height: rows.length * CELL_H }}>
            {rows.map((pitch) => (
              <div
                key={pitch}
                onClick={(e) => handleGridClick(e, pitch)}
                className={isBlackKey(pitch) ? "bg-slate-900/70" : "bg-slate-900/30"}
                style={{ height: CELL_H }}
              >
                <div className="pointer-events-none flex h-full">
                  {Array.from({ length }).map((_, i) => (
                    <div
                      key={i}
                      className={
                        "border-r border-slate-800/50 " + (i % 4 === 0 ? "border-l border-l-slate-700" : "")
                      }
                      style={{ width: CELL_W }}
                    />
                  ))}
                </div>
              </div>
            ))}

            {notes.map((note) => {
              const rowIndex = highestPitch - note.pitch;
              if (rowIndex < 0 || rowIndex >= rows.length) return null;
              const active = selected === note.id;
              return (
                <div
                  key={note.id}
                  onPointerDown={(e) => startDrag(e, note, "move")}
                  className={
                    "absolute rounded-sm hover:bg-cyan-400 " + (active ? "bg-cyan-300" : "bg-cyan-500")
                  }
                  style={{
                    left: note.start * CELL_W,
                    top: rowIndex * CELL_H + 1,
                    width: Math.max(6, note.duration * CELL_W - 2),
                    height: CELL_H - 2,
                    opacity: 0.4 + note.velocity * 0.6,
                    cursor: "grab",
                  }}
                  title={midiToName(note.pitch) + " - step " + note.start + " - " + note.duration + "/16"}
                >
                  <div
                    onPointerDown={(e) => startDrag(e, note, "resize")}
                    className="absolute right-0 top-0 h-full w-1.5 cursor-ew-resize rounded-r-sm bg-cyan-200/60"
                  />
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <p className="text-[10px] leading-tight text-slate-500">
        Click the grid to add a note. Drag to move; drag the right edge to resize. Overlapping notes
        sound together as chords.
      </p>
    </div>
  );
}
