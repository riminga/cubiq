/**
 * Подбирает варианты генератора головоломок так, чтобы уровни шли от лёгких к сложным.
 * Запуск: node scripts/pick-puzzles.ts — печатает массив VARIANTS для src/game/puzzles.ts.
 * Сложность — solveChance: шанс решить уровень, выбирая наугад среди ходов, очищающих линии.
 */
import { generatePuzzle, PUZZLE_COUNT, solveChance } from '../src/game/puzzles';

const SEARCH = Number(process.argv[2] ?? 300);
// Целевой шанс: от ~70% на первом уровне до ~3% на последнем, равномерно в логарифмах.
const target = (level: number) => Math.exp(Math.log(0.7) + (Math.log(0.03) - Math.log(0.7)) * ((level - 1) / (PUZZLE_COUNT - 1)));

const variants: number[] = [];
const seen = new Set<string>();
for (let level = 1; level <= PUZZLE_COUNT; level++) {
  let best: { variant: number; chance: number; distance: number } | null = null;
  for (let variant = 0; variant < SEARCH; variant++) {
    const puzzle = generatePuzzle(level, variant);
    if (!puzzle || seen.has(puzzle.board.join(','))) continue;
    const chance = solveChance(puzzle);
    const distance = Math.abs(Math.log(chance) - Math.log(target(level)));
    if (!best || distance < best.distance) best = { variant, chance, distance };
  }
  if (!best) throw new Error(`no puzzle for level ${level}`);
  seen.add(generatePuzzle(level, best.variant)!.board.join(','));
  variants.push(best.variant);
  console.error(`level ${level}: variant ${best.variant}, chance ${(best.chance * 100).toFixed(2)}% (target ${(target(level) * 100).toFixed(2)}%)`);
}
console.log(`const VARIANTS: readonly number[] = [${variants.join(', ')}];`);
