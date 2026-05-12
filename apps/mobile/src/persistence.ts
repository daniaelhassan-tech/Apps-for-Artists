import AsyncStorage from '@react-native-async-storage/async-storage';
import { captureException } from './sentry';

const KEY = '@ultramarine/player-stats/v1';

export interface PlayerStats {
  bestScore: number;
  roundsPlayed: number;
}

const DEFAULT_STATS: PlayerStats = {
  bestScore: 0,
  roundsPlayed: 0,
};

export async function loadStats(): Promise<PlayerStats> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return DEFAULT_STATS;
    const parsed = JSON.parse(raw) as Partial<PlayerStats>;
    return {
      bestScore: typeof parsed.bestScore === 'number' ? parsed.bestScore : DEFAULT_STATS.bestScore,
      roundsPlayed:
        typeof parsed.roundsPlayed === 'number' ? parsed.roundsPlayed : DEFAULT_STATS.roundsPlayed,
    };
  } catch (err) {
    captureException(err, { hint: 'loadStats failed' });
    return DEFAULT_STATS;
  }
}

export async function saveStats(stats: PlayerStats): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(stats));
  } catch (err) {
    captureException(err, { hint: 'saveStats failed' });
  }
}

export async function recordRound(score: number): Promise<PlayerStats> {
  const current = await loadStats();
  const next: PlayerStats = {
    bestScore: Math.max(current.bestScore, score),
    roundsPlayed: current.roundsPlayed + 1,
  };
  await saveStats(next);
  return next;
}
