export type StationId = 'pasang' | 'sinyal' | 'muatan';

export interface StationProgress {
  completed: boolean;
  parameters: Record<string, number>;
}

export type Visit = Partial<Record<StationId, StationProgress>>;
