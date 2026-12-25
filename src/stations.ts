export type StationId = 'A' | 'B' | 'C';

export interface CraneValue {
  mass: number;
  distance: number;
}

export interface StationState<T> {
  value: T;
  completed: boolean;
  hasResult: boolean;
}

export interface ProgressState {
  A: StationState<number>;
  B: StationState<number>;
  C: StationState<CraneValue>;
}

export type Visit = Partial<Record<StationId, StationState<unknown>>>;
