import { useNavigation } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  Animated,
  AppState,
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
import { EMPTY, fullLines, index, nearestPlacement, SIZE, stamp } from '@/game/board';
import {
  applyMove,
  newGame,
  newPuzzleGame,
  restoreGame,
  tick,
  TRAY_SIZE,
  type GameMode,
  type GameState,
} from '@/game/game';
import { moveFeedback, pickFeedback } from '@/game/haptics';
import { findHint, type Hint } from '@/game/hint';
import { PUZZLE_COUNT } from '@/game/puzzles';
import { useT, type StringKey } from '@/i18n';
import {
  dailyGame,
  hintsAvailable,
  modeBest,
  recordAbandon,
  recordGameOver,
  recordMove,
  rememberDailyStart,
  spendHint,
} from '@/state/progress';
import { getProfile, updateProfile, updateSettings, useProfile } from '@/state/profile';
import { useTheme } from '@/theme';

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

function startGame(mode: GameMode, level: number): GameState {
  const p = getProfile();
  switch (mode) {
    case 'classic': {
      const restored = p.saved && !p.saved.over ? restoreGame(p.saved, modeBest(p, 'classic')) : null;
      return restored ?? newGame(modeBest(p, 'classic'));
    }
    case 'timed':
      return newGame(modeBest(p, 'timed'), 'timed');
    case 'daily':
      return dailyGame();
    case 'puzzle':
      return newPuzzleGame(level);
  }
}

const formatTime = (ms: number) => {
  const total = Math.ceil(ms / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
};

interface GameScreenProps {
  mode: GameMode;
  level?: number;
  /** Выход в меню (или к списку уровней для головоломок). */
  onExit: () => void;
}

export function GameScreen({ mode, level = 1, onExit }: GameScreenProps) {
  const theme = useTheme();
  const t = useT();
  const profile = useProfile();
  const navigation = useNavigation();
  const { width, height } = useWindowDimensions();
  const boardOuter = Math.min(width - 24, height * 0.54, 460);
  const cell = Math.floor((boardOuter - BOARD_PAD * 2) / SIZE);
  const boardSize = cell * SIZE + BOARD_PAD * 2;
  const slotWidth = boardSize / TRAY_SIZE;
  const trayCell = Math.floor(Math.min(cell * 0.55, (slotWidth - 12) / 5));
  const slotHeight = trayCell * 5 + 16;
  // На тач-экранах поднимаем фигуру над пальцем, чтобы её было видно. Мышь ничего не закрывает.
  const lift = Platform.OS === 'web' ? 0 : cell * 1.2;

  const [game, setGame] = useState<GameState>(() => startGame(mode, level));
  // Рекорд режима на начало партии — чтобы понять, побит ли он.
  const [startBest, setStartBest] = useState(() => modeBest(getProfile(), mode));
  const [paused, setPaused] = useState(false);
  const [appActive, setAppActive] = useState(true);
  const [hint, setHint] = useState<Hint | null>(null);
  const [flash, setFlash] = useState<StringKey | null>(null);
  const [dragSlot, setDragSlot] = useState<number | null>(null);
  const [hover, setHover] = useState<Hover | null>(null);
  const [dragPos] = useState(() => new Animated.ValueXY());
  const [burst] = useState(() => new Animated.Value(1));
  const [pop] = useState(() => new Animated.Value(1));
  const [toast] = useState(() => new Animated.Value(0));
  const [liftAnim] = useState(() => new Animated.Value(0));
  const [shake] = useState(() => new Animated.Value(0));
  const [hintPulse] = useState(() => new Animated.Value(0));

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
    if (mode === 'daily') rememberDailyStart(gameRef.current);
  }, [mode]);

  useEffect(() => {
    metricsRef.current = { cell, lift, trayCell, slotWidth, slotHeight };
  }, [cell, lift, trayCell, slotWidth, slotHeight]);

  // Уход с экрана любым способом (кнопка, жест, «назад» на Android): засчитываем или сохраняем партию.
  useEffect(() => {
    const unsubscribe = navigation.addListener('removed', () => {
      // Классика просто остаётся сохранённой — её продолжат из меню.
      if (gameRef.current.mode !== 'classic') recordAbandon(gameRef.current);
    });
    // Событие приходит уже после размонтирования — отписываемся позже, как советует документация.
    return () => queueMicrotask(unsubscribe);
  }, [navigation]);

  // Свернули приложение — ставим на паузу, чтобы не тикало время.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      const active = state === 'active';
      setAppActive(active);
      if (!active) setPaused(true);
    });
    return () => sub.remove();
  }, []);

  // Таймер режима «На время».
  const timerRunning = game.mode === 'timed' && !game.over && !paused && appActive && profile.tutorialDone;
  useEffect(() => {
    if (!timerRunning) return;
    let last = Date.now();
    const id = setInterval(() => {
      const now = Date.now();
      const next = tick(gameRef.current, now - last);
      last = now;
      if (next === gameRef.current) return;
      gameRef.current = next;
      setGame(next);
      if (next.over) {
        playSound('gameover');
        recordGameOver(next);
      }
    }, 200);
    return () => clearInterval(id);
  }, [timerRunning]);

  // Подсказка мерцает, пока игрок не возьмёт фигуру.
  useEffect(() => {
    if (!hint) return;
    hintPulse.setValue(0);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(hintPulse, { toValue: 1, duration: 520, useNativeDriver: USE_NATIVE_DRIVER }),
        Animated.timing(hintPulse, { toValue: 0, duration: 520, useNativeDriver: USE_NATIVE_DRIVER }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [hint, hintPulse]);

  useEffect(() => {
    if (!flash) return;
    const timer = setTimeout(() => setFlash(null), 2200);
    return () => clearTimeout(timer);
  }, [flash]);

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

  // Конец игры: поле вздрагивает (кроме решённой головоломки).
  const failed = game.over && game.endReason !== 'solved';
  useEffect(() => {
    if (!failed) return;
    shake.setValue(0);
    Animated.timing(shake, {
      toValue: 1,
      duration: 420,
      easing: Easing.linear,
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  }, [failed, shake]);

  const showHint = () => {
    const current = gameRef.current;
    if (current.over) return;
    if (hint) return;
    const found = findHint(current);
    if (!found) {
      setFlash('noHintMove');
      return;
    }
    if (!spendHint(current)) {
      setFlash('noHints');
      return;
    }
    const next = { ...current, hintsUsed: current.hintsUsed + 1 };
    gameRef.current = next;
    setGame(next);
    setHint(found);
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
        if (next.over) setTimeout(() => playSound(next.endReason === 'solved' ? 'achievement' : 'gameover'), 380);
        recordMove(next);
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
      setHint(null);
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

  const begin = (next: GameState) => {
    gameRef.current = next;
    setGame(next);
    setStartBest(modeBest(getProfile(), next.mode));
    setPaused(false);
    setHint(null);
  };

  const restart = () => {
    recordAbandon(gameRef.current);
    if (game.mode === 'puzzle') begin(newPuzzleGame(game.level));
    else begin(startGame(game.mode, game.level));
  };

  const nextLevel = () => begin(newPuzzleGame(Math.min(PUZZLE_COUNT, game.level + 1)));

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

  const puzzle = game.mode === 'puzzle';
  const piecesLeft = game.tray.filter(Boolean).length + game.queue.length;
  const lowTime = game.mode === 'timed' && game.timeLeft <= 15_000;
  const hints = hintsAvailable(game, profile);
  const hintPiece = hint ? game.tray[hint.slot] : null;
  const exitLabel = puzzle ? t('levels') : t('mainMenu');

  let overTitle: StringKey = 'noMoves';
  if (game.endReason === 'solved') overTitle = 'puzzleSolved';
  else if (puzzle) overTitle = 'puzzleFailed';
  else if (game.endReason === 'timeUp') overTitle = 'timeUp';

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
          <View style={styles.headerSide}>
            <IconButton icon="❚❚" label={t('pause')} onPress={() => setPaused(true)} />
            <HintButton count={hints} label={t('hint')} onPress={showHint} active={hint !== null} />
          </View>
          <View style={styles.headerCenter}>
            {mode !== 'classic' && (
              <Text style={[styles.label, { color: theme.textMuted }]} numberOfLines={1}>
                {t(`mode.${mode}`).toUpperCase()}
              </Text>
            )}
            {puzzle ? (
              <>
                <Text style={[styles.levelTitle, { color: theme.text }]}>{t('level', { n: game.level })}</Text>
                <Text style={[styles.subtle, { color: theme.textMuted }]}>{t('piecesLeft', { n: piecesLeft })}</Text>
              </>
            ) : (
              <AnimatedNumber value={game.score} style={[styles.score, { color: theme.text }]} />
            )}
          </View>
          <View style={[styles.headerSide, styles.headerRight]}>
            {game.mode === 'timed' ? (
              <View style={styles.bestBox}>
                <Text style={[styles.label, { color: theme.textMuted }]}>⏱</Text>
                <Text style={[styles.timer, { color: lowTime ? '#FF5C5C' : theme.text }]}>
                  {formatTime(game.timeLeft)}
                </Text>
              </View>
            ) : puzzle ? null : (
              <View style={styles.bestBox}>
                <Text style={[styles.label, { color: theme.textMuted }]}>{t('best')}</Text>
                <Text style={[styles.best, { color: theme.accent }]}>👑 {game.best}</Text>
              </View>
            )}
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

          {hint && hintPiece && (
            <Animated.View
              pointerEvents="none"
              style={[
                StyleSheet.absoluteFill,
                { opacity: hintPulse.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0.85] }) },
              ]}>
              {hintPiece.shape.cells.map(([r, c]) => (
                <View
                  key={`${r}:${c}`}
                  style={{
                    position: 'absolute',
                    left: BOARD_PAD + (hint.col + c) * cell,
                    top: BOARD_PAD + (hint.row + r) * cell,
                  }}>
                  <Block size={cell} color={palette[hintPiece.color]} />
                </View>
              ))}
            </Animated.View>
          )}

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

          {flash && (
            <View pointerEvents="none" style={styles.flashBox}>
              <Text style={[styles.flashText, { color: theme.text, backgroundColor: theme.card }]}>{t(flash)}</Text>
            </View>
          )}
        </Animated.View>

        <View style={[styles.tray, { width: boardSize }]}>
          {game.tray.map((piece, slot) => {
            const fits = piece !== null && !game.over;
            const hinted = hint?.slot === slot && dragSlot === null;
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
                {hinted && (
                  <Animated.View
                    pointerEvents="none"
                    style={[
                      styles.slotGlow,
                      {
                        borderColor: theme.accent,
                        opacity: hintPulse.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }),
                      },
                    ]}
                  />
                )}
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
        {puzzle && <Text style={[styles.subtle, { color: theme.textMuted }]}>{t('puzzleGoal')}</Text>}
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
              <Text style={[styles.cardTitle, { color: theme.text }]}>
                {game.endReason === 'solved' ? '🎉 ' : ''}
                {t(overTitle)}
              </Text>
              {puzzle ? (
                <Text style={[styles.cardBest, { color: theme.textMuted }]}>{t('level', { n: game.level })}</Text>
              ) : (
                <>
                  <Text style={[styles.label, { color: theme.textMuted }]}>{t('score')}</Text>
                  <AnimatedNumber value={game.score} style={[styles.cardScore, { color: theme.text }]} />
                  {newRecord ? (
                    <Text style={[styles.newBest, { color: theme.accent }]}>🎉 {t('newRecord')}</Text>
                  ) : (
                    <Text style={[styles.cardBest, { color: theme.textMuted }]}>
                      {t('recordValue', { n: game.best })}
                    </Text>
                  )}
                  {game.mode === 'daily' && (
                    <Text style={[styles.cardBest, { color: theme.textMuted }]}>{t('dailyDone')}</Text>
                  )}
                </>
              )}

              {game.endReason === 'solved' ? (
                game.level < PUZZLE_COUNT ? (
                  <Button label={t('nextLevel')} onPress={nextLevel} style={styles.cardButton} />
                ) : (
                  <Text style={[styles.newBest, { color: theme.accent }]}>{t('allPuzzlesDone')}</Text>
                )
              ) : puzzle ? (
                <Button label={t('retry')} onPress={restart} style={styles.cardButton} />
              ) : game.mode !== 'daily' ? (
                <Button label={t('playAgain')} onPress={restart} style={styles.cardButton} />
              ) : null}
              <Button
                label={exitLabel}
                variant={game.mode === 'daily' ? 'primary' : 'secondary'}
                onPress={onExit}
                style={game.mode === 'daily' ? styles.cardButton : styles.cardButtonSecondary}
              />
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
              {game.mode !== 'daily' && (
                <Button
                  label={puzzle ? t('retry') : t('restart')}
                  variant="secondary"
                  onPress={restart}
                  style={styles.cardButtonSecondary}
                />
              )}
              <Button label={exitLabel} variant="secondary" onPress={onExit} style={styles.cardButtonSecondary} />
            </View>
          </PopIn>
        </View>
      )}

      {!profile.tutorialDone && (
        <Tutorial onDone={() => updateProfile((p) => ({ ...p, tutorialDone: true }))} />
      )}
    </View>
  );
}

/** Кнопка подсказки со счётчиком оставшихся. */
function HintButton({ count, label, onPress, active }: { count: number; label: string; onPress: () => void; active: boolean }) {
  const theme = useTheme();
  return (
    <View>
      <IconButton icon="💡" label={label} onPress={onPress} />
      <View
        pointerEvents="none"
        style={[styles.badge, { backgroundColor: count > 0 ? theme.accent : theme.emptyCell, opacity: active ? 0.5 : 1 }]}>
        <Text style={[styles.badgeText, { color: count > 0 ? '#1A1405' : theme.textMuted }]}>{count}</Text>
      </View>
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
  headerSide: {
    flexDirection: 'row',
    gap: 8,
    width: 100,
  },
  headerRight: {
    justifyContent: 'flex-end',
  },
  headerCenter: {
    flex: 1,
    alignItems: 'center',
  },
  bestBox: {
    alignItems: 'flex-end',
    minWidth: 44,
  },
  timer: {
    fontSize: 22,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  levelTitle: {
    fontSize: 26,
    fontWeight: '800',
  },
  subtle: {
    fontSize: 13,
    fontWeight: '600',
  },
  badge: {
    position: 'absolute',
    right: -4,
    top: -4,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '800',
  },
  slotGlow: {
    position: 'absolute',
    left: 4,
    right: 4,
    top: 4,
    bottom: 4,
    borderRadius: 14,
    borderWidth: 3,
  },
  flashBox: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: '8%',
    alignItems: 'center',
  },
  flashText: {
    fontSize: 15,
    fontWeight: '700',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
    overflow: 'hidden',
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
