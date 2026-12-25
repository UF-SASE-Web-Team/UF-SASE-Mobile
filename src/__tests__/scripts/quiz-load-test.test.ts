import { isProductionUrl, parseLoadTestArgs, percentile } from '../../../scripts/quiz-load-test.ts';

describe('quiz load test', () => {
  it('refuses the production project', () => {
    expect(isProductionUrl('https://lbauzxflhubvbnrkbprp.supabase.co')).toBe(true);
    expect(isProductionUrl('https://yoazhfliefswktpszaob.supabase.co')).toBe(false);
    expect(isProductionUrl('http://127.0.0.1:54321')).toBe(false);
  });

  it('defaults to 300 players and rejects bad numbers', () => {
    expect(parseLoadTestArgs([])).toEqual({
      players: 300,
      questions: 5,
      timeLimitSeconds: 10,
      keep: false,
      allowProduction: false,
      signIn: false,
      pollMultiplier: 1,
    });
    expect(parseLoadTestArgs(['--allow-production']).allowProduction).toBe(true);
    expect(parseLoadTestArgs(['--players=50', '--keep']).players).toBe(50);
    expect(() => parseLoadTestArgs(['--players=0'])).toThrow('--players');
  });

  it('computes percentiles from sorted samples', () => {
    const samples = Array.from({ length: 100 }, (_, i) => i + 1);
    expect(percentile(samples, 50)).toBe(50);
    expect(percentile(samples, 95)).toBe(95);
    expect(percentile([], 95)).toBe(0);
  });
});
