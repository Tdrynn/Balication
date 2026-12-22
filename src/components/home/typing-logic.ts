export type Phase = 'typing' | 'holding' | 'deleting' | 'gap';
export type TypingState = { index: number; shown: number; phase: Phase };

export const TYPE_MS = 70;
export const HOLD_MS = 1600;
export const DELETE_MS = 32;
export const GAP_MS = 350;

export function pickNext(count: number, previous: number, rnd: () => number = Math.random): number {
    if (count <= 1) return 0;
    const n = Math.floor(rnd() * (count - 1));
    return n >= previous ? n + 1 : n;
}

export function step(
    s: TypingState,
    phrases: string[],
    rnd: () => number = Math.random,
): { state: TypingState; delay: number } {
    const len = phrases[s.index]?.length ?? 0;
    switch (s.phase) {
        case 'typing': {
            const shown = Math.min(len, s.shown + 1);
            return shown >= len
                ? { state: { ...s, shown, phase: 'holding' }, delay: HOLD_MS }
                : { state: { ...s, shown }, delay: TYPE_MS };
        }
        case 'holding':
            return { state: { ...s, phase: 'deleting' }, delay: DELETE_MS };
        case 'deleting': {
            const shown = Math.max(0, s.shown - 1);
            return shown <= 0
                ? { state: { ...s, shown: 0, phase: 'gap' }, delay: GAP_MS }
                : { state: { ...s, shown }, delay: DELETE_MS };
        }
        default:
            return { state: { index: pickNext(phrases.length, s.index, rnd), shown: 0, phase: 'typing' }, delay: TYPE_MS };
    }
}