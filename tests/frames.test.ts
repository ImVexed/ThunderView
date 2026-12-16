import { afterEach, expect, it, vi } from 'vitest';
import { everyFrame } from '../src/lib/ui/frames.ts';

afterEach(() => vi.unstubAllGlobals());

it('never runs time backwards or jumps ahead', () => {
	const queue: FrameRequestCallback[] = [];
	vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => queue.push(callback));
	vi.stubGlobal('performance', { now: () => 1000 });
	const steps: number[] = [];
	everyFrame((seconds) => {
		steps.push(seconds);
		return steps.length < 4;
	});
	// The first frame of a loop can be stamped before the loop was started.
	for (const time of [990, 1006, 9000, 9016]) queue.shift()!(time);
	expect(steps[0]).toBe(0);
	expect(steps[1]).toBeCloseTo(0.016);
	expect(steps[2]).toBe(0.1);
	expect(queue).toHaveLength(0);
});
