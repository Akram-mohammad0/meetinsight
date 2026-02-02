import { useEffect, useRef } from "react";

/**
 * Audio Streamer — Whisper Real-Time
 * - Mic → PCM16
 * - 16kHz mono
 * - 20ms chunks
 * - Auto start / stop
 */
export default function useAudioStreamer({
  enabled = false,
  audioStream,
  onAudioChunk,
}) {
  const audioCtxRef = useRef(null);
  const sourceRef = useRef(null);
  const workletNodeRef = useRef(null);

  useEffect(() => {
    if (!enabled || !audioStream || !onAudioChunk) return;

    let cancelled = false;

    const initAudio = async () => {
      try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        const ctx = new AudioContext({ sampleRate: 16000 });
        audioCtxRef.current = ctx;

        // Load the worklet
        await ctx.audioWorklet.addModule("/audio-processor.js");
        if (cancelled) return;

        const source = ctx.createMediaStreamSource(audioStream);
        sourceRef.current = source;

        const workletNode = new AudioWorkletNode(ctx, "audio-processor");
        workletNodeRef.current = workletNode;

        // 🔥 Resume context (required by many browsers)
        if (ctx.state === "suspended") {
          await ctx.resume();
        }

        workletNode.port.onmessage = (event) => {
          const input = event.data;

          // Float32 → PCM16
          const pcm16 = new Int16Array(input.length);
          for (let i = 0; i < input.length; i++) {
            pcm16[i] = Math.max(-1, Math.min(1, input[i])) * 0x7fff;
          }

          onAudioChunk(pcm16.buffer);
        };

        source.connect(workletNode);
        workletNode.connect(ctx.destination);
      } catch (err) {
        console.error("AudioWorklet initialization failed:", err);
      }
    };

    initAudio();

    return () => {
      cancelled = true;
      workletNodeRef.current?.disconnect();
      sourceRef.current?.disconnect();
      audioCtxRef.current?.close().catch(() => { });

      audioCtxRef.current = null;
      sourceRef.current = null;
      workletNodeRef.current = null;
    };
  }, [enabled, audioStream, onAudioChunk]);
}
