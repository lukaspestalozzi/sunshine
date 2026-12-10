/**
 * The e2e probe (src/ports/probe.ts): the records of the app's drawing and work in this page load
 * (STEPS.md 4.6 items 8–11) and the handles that the features register for the seam.
 */
import type { ComputationEvent, LatLon, MapFrame, SelectedTimeChange, TakenPosition } from '../../src/e2e/test-api';
import type { Probe, ProbeHandles } from '../../src/ports/probe';
import type { Clock } from '../../src/ports/clock';

export class Recorder implements Probe {
  readonly active = true;
  readonly frames: MapFrame[] = [];
  readonly computations: ComputationEvent[] = [];
  readonly selectedTimes: SelectedTimeChange[] = [];
  readonly taken: TakenPosition[] = [];
  handles: Partial<ProbeHandles> = {};
  readonly whenReady: Promise<void>;
  private markReady!: () => void;

  constructor(
    private readonly clock: Clock,
    private readonly launch: number,
  ) {
    this.whenReady = new Promise<void>((resolve) => (this.markReady = resolve));
  }

  ready(): void {
    this.markReady();
  }

  frame(frame: Omit<MapFrame, 'seq' | 'launch' | 'at'>): void {
    this.frames.push({ ...frame, seq: this.frames.length + 1, launch: this.launch, at: this.clock.now() });
  }

  computation(event: Omit<ComputationEvent, 'seq' | 'launch' | 'at'>): void {
    this.computations.push({
      ...event,
      seq: this.computations.length + 1,
      launch: this.launch,
      at: this.clock.now(),
    });
  }

  selectedTime(time: number): void {
    this.selectedTimes.push({ seq: this.selectedTimes.length + 1, launch: this.launch, at: this.clock.now(), time });
  }

  positionTaken(position: LatLon, accuracyM: number): void {
    this.taken.push({ launch: this.launch, at: this.clock.now(), position, accuracyM });
  }

  provide(handles: Partial<ProbeHandles>): void {
    this.handles = { ...this.handles, ...handles };
  }
}
