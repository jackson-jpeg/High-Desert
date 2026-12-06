import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";
import { PROCESSOR_NAME } from "@/audio/processing";
import { build, OUT } from "../../../../scripts/audio/build-worklet.mjs";

/**
 * public/audio/dsp-worklet.js is committed (the deploy has no build step for
 * public/), so it must be exactly what src/audio/dsp/ builds to: a DSP fix
 * that was never rebuilt would ship the old sound while every test of the
 * source passed.
 */
describe("dsp-worklet.js", () => {
  it("is a fresh build of src/audio/dsp/ (run node scripts/audio/build-worklet.mjs)", () => {
    expect(readFileSync(OUT, "utf8") === build()).toBe(true);
  });

  it("registers the processor the page asks for, and loads as a classic script", () => {
    const js = readFileSync(OUT, "utf8");
    const name = /const PROCESSOR_NAME = "([^"]+)"/.exec(js)?.[1];
    expect(name).toBe(PROCESSOR_NAME);
    expect(js).toMatch(/registerProcessor\(PROCESSOR_NAME, /);
    expect(js).not.toMatch(/^\s*(import|export)\s/m);
  });

  it("told to stop (the page went plain for underruns), the built processor ends itself; until then it keeps running", () => {
    let Ctor: (new (o: unknown) => { port: { onmessage: ((e: { data: unknown }) => void) | null }; process: (i: Float32Array[][], o: Float32Array[][]) => boolean }) | null = null;
    class AudioWorkletProcessor {
      port = { onmessage: null as ((e: { data: unknown }) => void) | null, postMessage: () => {} };
    }
    runInNewContext(readFileSync(OUT, "utf8"), {
      sampleRate: 48000,
      AudioWorkletProcessor,
      registerProcessor: (_n: string, c: typeof Ctor) => (Ctor = c),
      Float32Array,
      Math,
    });
    const p = new Ctor!({ processorOptions: { level: true, cleanup: false, startGainDb: 0 } });
    const block = () => {
      const input = [[new Float32Array(128).fill(0.1), new Float32Array(128).fill(0.1)]];
      const output = [[new Float32Array(128), new Float32Array(128)]];
      return p.process(input, output);
    };
    expect(block()).toBe(true);
    expect(block()).toBe(true);
    p.port.onmessage!({ data: { type: "stop" } });
    expect(block()).toBe(false);
  });
});
