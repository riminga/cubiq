import { useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  Animated,
  Easing,
  Platform,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type GestureResponderEvent,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { playSound, syncMusic } from '@/audio/sounds';
import { newlyUnlocked, statsAfterGame, statsAfterMove, type AchievementId } from '@/game/achievements';
import { EMPTY, fullLines, index, nearestPlacement, SIZE, stamp } from '@/game/board';
import { applyMove, newGame, restoreGame, saveGame, TRAY_SIZE, type GameState } from '@/game/game';
import { moveFeedback, pickFeedback, successFeedback } from '@/game/haptics';
import { useT } from '@/i18n';
import { getProfile, updateProfile, updateSettings, useProfile } from '@/state/profile';
import { useTheme } from '@/theme';

import { AchievementToast } from '../achievement-toast';
import { Tutorial } from '../tutorial';
import { AnimatedNumber, Button, IconButton, PopIn, USE_NATIVE_DRIVER } from '../ui';
import { Block, EmptyCell, PieceView } from './block';

const BOARD_PAD = 6;

interface Hover {
  row: number;
  col: number;
  valid: boolean;
}

interface Point {
  x: number;
  y: number;
}

function initialGame(): GameState {
  const p = getProfile();
  const restored = p.saved && !p.saved.over ? restoreGame(p.saved, p.stats.bestScore) : null;
  return restored ?? newGame(p.stats.bestScore);
}

/** Записывает ход в профиль: партия, статистика, достижения. Возвращает новые достижения. */
function recordMove(next: GameState): AchievementId[] {
  const p = getProfile();
  let stats = statsAfterMove(p.stats, next);
  if (next.over) stats = statsAfterGame(stats, next.score);
  const unlocked = newlyUnlocked({ stats, game: next }, p.achievements);
  const now = Date.now();
  updateProfile((prev) => ({
    ...prev,
    stats,
    achievements: { ...prev.achievements, ...Object.fromEntries(unlocked.map((id) => [id, now])) },
    saved: next.over ? null : saveGame(next),
  }));
  return unlocked;
}

/** Партию бросили на середине (рестарт) — засчитываем её, если были очки. */
function recordAbandoned(game: GameState): AchievementId[] {
  if (game.over || game.score === 0) return [];
  const p = getProfile();
  const stats = statsAfterGame(p.stats, game.score);
  const unlocked = newlyUnlocked({ stats, game }, p.achievements);
  const now = Date.now();
  updateProfile((prev) => ({
    ...prev,
    stats,
    achievements: { ...prev.achievements, ...Object.fromEntries(unlocked.map((id) => [id, now])) },
  }));
  return unlocked;
}

export function GameScreen({ onExit }: { onExit: () => void }) {
  const theme = useTheme();
  const t = useT();
  const profile = useProfile();
  const { width, height } = useWindowDimensions();
  const boardOuter = Math.min(width - 24, height * 0.56, 460);
  const cell = Math.floor((boardOuter - BOARD_PAD * 2) / SIZE);
  const boardSize = cell * SIZE + BOARD_PAD * 2;
  const slotWidth = boardSize / TRAY_SIZE;
  const trayCell = Math.floor(Math.min(cell * 0.55, (slotWidth - 12) / 5));
  const slotHeight = trayCell * 5 + 16;
  // На тач-экранах поднимаем фигуру над пальцем, чтобы её было видно. Мышь ничего не закрывает.
  const lift = Platform.OS === 'web' ? 0 : cell * 1.2;

  const [game, setGame] = useState<GameState>(initialGame);
  // Рекорд на начало партии — чтобы понять, побит ли он.
  const [startBest, setStartBest] = useState(() => getProfile().stats.bestScore);
  const [paused, setPaused] = useState(false);
  const [toastQueue, setToastQueue] = useState<AchievementId[]>([]);
  const [dragSlot, setDragSlot] = useState<number | null>(null);
  const [hover, setHover] = useState<Hover | null>(null);
  const [dragPos] = useState(() => new Animated.ValueXY());
  const [burst] = useState(() => new Animated.Value(1));
  const [pop] = useState(() => new Animated.Value(1));
  const [toast] = useState(() => new Animated.Value(0));
  const [liftAnim] = useState(() => new Animated.Value(0));
  const [shake] = useState(() => new Animated.Value(0));

  const gameRef = useRef(game);
  const metricsRef = useRef({ cell, lift, trayCell, slotWidth, slotHeight });
  const hoverRef = useRef<Hover | null>(null);
  const boardRef = useRef<ComponentRef<typeof View>>(null);
  const rootRef = useRef<ComponentRef<typeof View>>(null);
  const boardOrigin = useRef<Point>({ x: 0, y: 0 });
  const rootOrigin = useRef<Point>({ x: 0, y: 0 });
  const slotRefs = useRef<(ComponentRef<typeof View> | null)[]>([]);
  const slotOrigins = useRef<(Point | undefined)[]>([]);
  // Точка, за которую взяли фигуру, в долях её размера (0..1).
  const grabRef = useRef({ fx: 0.5, fy: 0.5 });

  useEffect(() => {
    gameRef.current = game;
  }, [game]);

  useEffect(() => {
    metricsRef.current = { cell, lift, trayCell, slotWidth, slotHeight };
  }, [cell, lift, trayCell, slotWidth, slotHeight]);

  // Эффекты хода: «пружинка» поставленной фигуры, разлёт очищенных блоков, тост с очками.
  const lastMove = game.lastMove;
  useEffect(() => {
    if (!lastMove) return;
    pop.setValue(0);
    Animated.spring(pop, { toValue: 1, friction: 5, tension: 160, useNativeDriver: USE_NATIVE_DRIVER }).start();
    if (lastMove.lines > 0) {
      burst.setValue(0);
      Animated.timing(burst, {
        toValue: 1,
        duration: 620,
        easing: Easing.out(Easing.quad),
        useNativeDriver: USE_NATIVE_DRIVER,
      }).start();
      toast.setValue(0);
      Animated.sequence([
        Animated.spring(toast, { toValue: 1, friction: 6, tension: 140, useNativeDriver: USE_NATIVE_DRIVER }),
        Animated.delay(600),
        Animated.timing(toast, { toValue: 0, duration: 280, useNativeDriver: USE_NATIVE_DRIVER }),
      ]).start();
    }
  }, [lastMove, pop, burst, toast]);

  // Конец игры: поле вздрагивает.
  const over = game.over;
  useEffect(() => {
    if (!over) return;
    shake.setValue(0);
    Animated.timing(shake, {
      toValue: 1,
      duration: 420,
      easing: Easing.linear,
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  }, [over, shake]);

  const announce = (unlocked: AchievementId[]) => {
    if (unlocked.length === 0) return;
    setToastQueue((q) => [...q, ...unlocked]);
    setTimeout(() => {
      playSound('achievement');
      successFeedback();
    }, 450);
  };

  // Обработчики перетаскивания: читают refs только при событиях, не во время рендера.
  const measure = () => {
    boardRef.current?.measureInWindow((x, y) => {
      boardOrigin.current = { x, y };
    });
    rootRef.current?.measureInWindow((x, y) => {
      rootOrigin.current = { x, y };
    });
    slotRefs.current.forEach((el, slot) =>
      el?.measureInWindow((x, y) => {
        slotOrigins.current[slot] = { x, y };
      }),
    );
  };

  /** Запоминает, за какое место фигуры в лотке взяли, чтобы она не прыгала под курсором. */
  const grab = (slot: number, x: number, y: number) => {
    const piece = gameRef.current.tray[slot];
    const origin = slotOrigins.current[slot];
    const m = metricsRef.current;
    if (!piece || !origin) {
      grabRef.current = { fx: 0.5, fy: 0.5 };
      return;
    }
    const w = piece.shape.cols * m.trayCell;
    const h = piece.shape.rows * m.trayCell;
    const left = origin.x + (m.slotWidth - w) / 2;
    const top = origin.y + (m.slotHeight - h) / 2;
    const clamp = (v: number) => Math.min(1, Math.max(0, v));
    grabRef.current = { fx: clamp((x - left) / w), fy: clamp((y - top) / h) };
  };

  const setHoverIfChanged = (next: Hover | null) => {
    const prev = hoverRef.current;
    if (prev === next) return;
    if (prev && next && prev.row === next.row && prev.col === next.col && prev.valid === next.valid) return;
    hoverRef.current = next;
    setHover(next);
  };

  const track = (slot: number, x: number, y: number) => {
    const piece = gameRef.current.tray[slot];
    if (!piece) return;
    const { cell: size, lift: up } = metricsRef.current;
    const { fx, fy } = grabRef.current;
    const left = x - fx * piece.shape.cols * size;
    const grabbedTop = y - fy * piece.shape.rows * size;
    // Подъём над пальцем добавляется анимацией liftAnim, а для расчёта клетки берём итоговый.
    const top = grabbedTop - up;
    dragPos.setValue({ x: left - rootOrigin.current.x, y: grabbedTop - rootOrigin.current.y });

    const col = (left - boardOrigin.current.x - BOARD_PAD) / size;
    const row = (top - boardOrigin.current.y - BOARD_PAD) / size;
    const target = nearestPlacement(gameRef.current.board, piece.shape, row, col);
    setHoverIfChanged(target ? { ...target, valid: true } : null);
  };

  const finish = (slot: number, commit: boolean) => {
    const target = hoverRef.current;
    if (commit && target?.valid) {
      const next = applyMove(gameRef.current, slot, target.row, target.col);
      if (next) {
        gameRef.current = next;
        setGame(next);
        moveFeedback(next);
        const lines = next.lastMove?.lines ?? 0;
        playSound(lines === 0 ? 'place' : (next.lastMove?.combo ?? 0) > 1 ? 'combo' : 'clear');
        if (next.over) setTimeout(() => playSound('gameover'), 380);
        announce(recordMove(next));
      }
    }
    hoverRef.current = null;
    setHover(null);
    setDragSlot(null);
  };

  const canDrag = (slot: number) =>
    !gameRef.current.over && gameRef.current.tray[slot] != null;

  const dragHandlers = (slot: number) => ({
    onStartShouldSetResponder: () => canDrag(slot),
    onMoveShouldSetResponder: () => canDrag(slot),
    onResponderTerminationRequest: () => false,
    onResponderGrant: (e: GestureResponderEvent) => {
      grab(slot, e.nativeEvent.pageX, e.nativeEvent.pageY);
      pickFeedback();
      playSound('pick');
      measure();
      liftAnim.setValue(0);
      Animated.timing(liftAnim, {
        toValue: -metricsRef.current.lift,
        duration: 120,
        useNativeDriver: false,
      }).start();
      setDragSlot(slot);
      track(slot, e.nativeEvent.pageX, e.nativeEvent.pageY);
    },
    onResponderMove: (e: GestureResponderEvent) => track(slot, e.nativeEvent.pageX, e.nativeEvent.pageY),
    onResponderRelease: () => finish(slot, true),
    onResponderTerminate: () => finish(slot, false),
  });

  const restart = () => {
    announce(recordAbandoned(gameRef.current));
    const best = getProfile().stats.bestScore;
    const next = newGame(best);
    gameRef.current = next;
    setGame(next);
    setStartBest(best);
    setPaused(false);
    updateProfile((p) => ({ ...p, saved: saveGame(next) }));
  };

  const dragPiece = dragSlot !== null ? game.tray[dragSlot] : null;
  const palette = theme.palette;

  // Подсветка: куда встанет фигура и какие линии она очистит.
  const preview = new Set<number>();
  let previewLines = new Set<number>();
  if (dragPiece && hover?.valid) {
    for (const [r, c] of dragPiece.shape.cells) preview.add(index(hover.row + r, hover.col + c));
    previewLines = fullLines(stamp(game.board, dragPiece.shape, hover.row, hover.col, dragPiece.color)).cells;
  }
  const placedCells = new Set(game.lastMove?.placed ?? []);

  const toastText = game.lastMove
    ? [
        `+${game.lastMove.points}`,
        game.lastMove.combo > 1 ? t('combo', { n: game.lastMove.combo }) : null,
        game.lastMove.lines > 1 ? t('lines', { n: game.lastMove.lines }) : null,
      ]
        .filter(Boolean)
        .join('  ·  ')
    : '';

  const newRecord = game.score > 0 && game.score > startBest;
  const shakeX = shake.interpolate({
    inputRange: [0, 0.15, 0.3, 0.45, 0.6, 0.75, 1],
    outputRange: [0, -8, 7, -6, 4, -2, 0],
  });

  return (
    <View
      ref={rootRef}
      style={[styles.root, { backgroundColor: theme.background }]}
      onLayout={() =>
        rootRef.current?.measureInWindow((x, y) => {
          rootOrigin.current = { x, y };
        })
      }>
      <SafeAreaView style={styles.safe}>
        <View style={[styles.header, { width: boardSize }]}>
          <IconButton icon="❚❚" label={t('pause')} onPress={() => setPaused(true)} />
          <AnimatedNumber value={game.score} style={[styles.score, { color: theme.text }]} />
          <View style={styles.bestBox}>
            <Text style={[styles.label, { color: theme.textMuted }]}>{t('best')}</Text>
            <Text style={[styles.best, { color: theme.accent }]}>👑 {game.best}</Text>
          </View>
        </View>

        <Animated.View
          ref={boardRef}
          onLayout={() =>
            boardRef.current?.measureInWindow((x, y) => {
              boardOrigin.current = { x, y };
            })
          }
          style={[
            styles.board,
            {
              width: boardSize,
              height: boardSize,
              padding: BOARD_PAD,
              backgroundColor: theme.board,
              transform: [{ translateX: shakeX }],
            },
          ]}>
          {game.board.map((value, i) => {
            let content;
            if (dragPiece && previewLines.has(i)) {
              content = <Block size={cell} color={palette[dragPiece.color]} />;
            } else if (dragPiece && preview.has(i)) {
              content = <Block size={cell} color={palette[dragPiece.color]} opacity={0.45} />;
            } else if (value !== EMPTY) {
              content = <Block size={cell} color={palette[value]} />;
            } else {
              content = <EmptyCell size={cell} color={theme.emptyCell} />;
            }
            if (value !== EMPTY && placedCells.has(i) && !dragPiece) {
              content = (
                <Animated.View
                  style={{ transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) }] }}>
                  {content}
                </Animated.View>
              );
            }
            return (
              <View key={i} style={{ width: cell, height: cell }}>
                {content}
              </View>
            );
          })}

          <Burst lastMove={game.lastMove} burst={burst} cell={cell} palette={palette} />

          <Animated.View
            pointerEvents="none"
            style={[
              styles.toast,
              {
                opacity: toast.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 1] }),
                transform: [
                  { translateY: toast.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) },
                  { scale: toast.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) },
                ],
              },
            ]}>
            <Text style={[styles.toastText, { color: theme.text, backgroundColor: theme.card }]}>{toastText}</Text>
          </Animated.View>
        </Animated.View>

        <View style={[styles.tray, { width: boardSize }]}>
          {game.tray.map((piece, slot) => {
            const fits = piece !== null && !game.over;
            return (
              <View
                key={piece?.id ?? `empty-${slot}`}
                ref={(el) => {
                  slotRefs.current[slot] = el;
                }}
                onLayout={() =>
                  slotRefs.current[slot]?.measureInWindow((x, y) => {
                    slotOrigins.current[slot] = { x, y };
                  })
                }
                style={[styles.slot, { width: slotWidth, height: slotHeight }]}
                {...dragHandlers(slot)}>
                {piece && (
                  <PopIn delay={slot * 70}>
                    <View style={{ opacity: dragSlot === slot ? 0 : fits ? 1 : 0.35 }}>
                      <PieceView shape={piece.shape} cell={trayCell} color={palette[piece.color]} />
                    </View>
                  </PopIn>
                )}
              </View>
            );
          })}
        </View>
      </SafeAreaView>

      {dragPiece && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.floating,
            { transform: [{ translateX: dragPos.x }, { translateY: Animated.add(dragPos.y, liftAnim) }] },
          ]}>
          <PieceView
            shape={dragPiece.shape}
            cell={cell}
            color={palette[dragPiece.color]}
            opacity={hover?.valid ? 0.95 : 0.8}
          />
        </Animated.View>
      )}

      {game.over && (
        <View style={[styles.overlay, { backgroundColor: theme.overlay }]}>
          <PopIn from={0.8} delay={350}>
            <View style={[styles.card, { backgroundColor: theme.card }]}>
              <Text style={[styles.cardTitle, { color: theme.text }]}>{t('noMoves')}</Text>
              <Text style={[styles.label, { color: theme.textMuted }]}>{t('score')}</Text>
              <AnimatedNumber value={game.score} style={[styles.cardScore, { color: theme.text }]} />
              {newRecord ? (
                <Text style={[styles.newBest, { color: theme.accent }]}>🎉 {t('newRecord')}</Text>
              ) : (
                <Text style={[styles.cardBest, { color: theme.textMuted }]}>{t('recordValue', { n: game.best })}</Text>
              )}
              <Button label={t('playAgain')} onPress={restart} style={styles.cardButton} />
              <Button label={t('mainMenu')} variant="secondary" onPress={onExit} style={styles.cardButtonSecondary} />
            </View>
          </PopIn>
        </View>
      )}

      {paused && !game.over && (
        <View style={[styles.overlay, { backgroundColor: theme.overlay }]}>
          <PopIn from={0.85}>
            <View style={[styles.card, { backgroundColor: theme.card }]}>
              <Text style={[styles.cardTitle, { color: theme.text }]}>{t('pause')}</Text>
              <View style={styles.quickToggles}>
                <IconButton
                  icon={profile.settings.sound ? '🔊' : '🔇'}
                  label={t('sound')}
                  onPress={() => updateSettings({ sound: !profile.settings.sound })}
                  size={52}
                />
                <IconButton
                  icon={profile.settings.music ? '🎵' : '🚫'}
                  label={t('music')}
                  onPress={() => {
                    updateSettings({ music: !profile.settings.music });
                    syncMusic();
                  }}
                  size={52}
                />
              </View>
              <Button label={t('resume')} onPress={() => setPaused(false)} style={styles.cardButton} />
              <Button label={t('restart')} variant="secondary" onPress={restart} style={styles.cardButtonSecondary} />
              <Button label={t('mainMenu')} variant="secondary" onPress={onExit} style={styles.cardButtonSecondary} />
            </View>
          </PopIn>
        </View>
      )}

      {!profile.tutorialDone && (
        <Tutorial onDone={() => updateProfile((p) => ({ ...p, tutorialDone: true }))} />
      )}

      <AchievementToast id={toastQueue[0] ?? null} onDone={() => setToastQueue((q) => q.slice(1))} />
    </View>
  );
}

/** Очищенные блоки разлетаются волной от поставленной фигуры. */
function Burst({
  lastMove,
  burst,
  cell,
  palette,
}: {
  lastMove: GameState['lastMove'];
  burst: Animated.Value;
  cell: number;
  palette: readonly string[];
}) {
  if (!lastMove || lastMove.lines === 0) return null;
  const cx = lastMove.placed.reduce((s, i) => s + (i % SIZE), 0) / lastMove.placed.length;
  const cy = lastMove.placed.reduce((s, i) => s + Math.floor(i / SIZE), 0) / lastMove.placed.length;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {lastMove.cleared.map((i, k) => {
        const row = Math.floor(i / SIZE);
        const col = i % SIZE;
        const dx = col - cx;
        const dy = row - cy;
        const dist = Math.hypot(dx, dy);
        const delay = Math.min(0.35, dist * 0.045);
        const end = Math.min(1, delay + 0.6);
        const len = dist || 1;
        return (
          <Animated.View
            key={`${lastMove.id}-${i}`}
            style={{
              position: 'absolute',
              left: BOARD_PAD + col * cell,
              top: BOARD_PAD + row * cell,
              opacity: burst.interpolate({ inputRange: [0, delay, end, 1], outputRange: [1, 1, 0, 0] }),
              transform: [
                { translateX: burst.interpolate({ inputRange: [0, delay, end, 1], outputRange: [0, 0, (dx / len) * cell * 0.6, (dx / len) * cell * 0.6] }) },
                { translateY: burst.interpolate({ inputRange: [0, delay, end, 1], outputRange: [0, 0, (dy / len) * cell * 0.6 - cell * 0.3, (dy / len) * cell * 0.6 - cell * 0.3] }) },
                { scale: burst.interpolate({ inputRange: [0, delay, delay + 0.12, end, 1], outputRange: [1, 1, 1.2, 0.2, 0.2] }) },
                { rotate: burst.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${(k % 2 ? 1 : -1) * 40}deg`] }) },
              ],
            }}>
            <Block size={cell} color={palette[lastMove.clearedColors[k]]} />
            <Animated.View
              style={[
                styles.flash,
                {
                  borderRadius: cell * 0.2,
                  opacity: burst.interpolate({ inputRange: [0, delay, delay + 0.15, 1], outputRange: [0.9, 0.9, 0, 0] }),
                },
              ]}
            />
          </Animated.View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    // В вебе выделенный текст запускает нативный dragstart браузера,
    // и React Native Web прерывает перетаскивание фигуры.
    userSelect: 'none',
  },
  safe: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 20,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  bestBox: {
    alignItems: 'flex-end',
    minWidth: 44,
  },
  label: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.2,
  },
  best: {
    fontSize: 17,
    fontWeight: '700',
  },
  score: {
    fontSize: 44,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  board: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    borderRadius: 14,
  },
  flash: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    backgroundColor: '#FFFFFF',
  },
  toast: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: '42%',
    alignItems: 'center',
  },
  toastText: {
    fontSize: 22,
    fontWeight: '800',
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderRadius: 14,
    overflow: 'hidden',
  },
  tray: {
    flexDirection: 'row',
  },
  slot: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  floating: {
    position: 'absolute',
    left: 0,
    top: 0,
  },
  overlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    borderRadius: 24,
    paddingVertical: 28,
    paddingHorizontal: 32,
    alignItems: 'center',
    gap: 6,
    minWidth: 280,
  },
  cardTitle: {
    fontSize: 24,
    fontWeight: '800',
    marginBottom: 12,
  },
  cardScore: {
    fontSize: 52,
    fontWeight: '800',
  },
  cardBest: {
    fontSize: 15,
    fontWeight: '600',
  },
  newBest: {
    fontSize: 17,
    fontWeight: '800',
  },
  cardButton: {
    alignSelf: 'stretch',
    marginTop: 16,
  },
  cardButtonSecondary: {
    alignSelf: 'stretch',
    marginTop: 4,
  },
  quickToggles: {
    flexDirection: 'row',
    gap: 16,
    marginBottom: 4,
  },
});
