import { CONFIG } from './config';

export const GRADES = ['7a', '7b', '7c', '8a'];

export interface State {
  day: number;
  maxDays: number;
  kraft: number;
  ausdauer: number;
  sent: number; // number of grades sent (0..4)
  attempts: number;
  gripLeft?: number; // % grip left when the 8a was sent
}

export function newState(): State {
  return { day: 0, maxDays: CONFIG.days, kraft: 20, ausdauer: 20, sent: 0, attempts: 0 };
}

export const daysLeft = (s: State) => s.maxDays - s.day;
export const clampStat = (v: number) => Math.max(0, Math.min(99, Math.round(v)));
