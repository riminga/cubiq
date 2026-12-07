import { useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  Animated,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type GestureResponderEvent,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EMPTY, fullLines, index, nearestPlacement, SIZE, stamp } from '@/game/board';
import { applyMove, newGame, TRAY_SIZE, type GameState } from '@/game/game';
import { moveFeedback, pickFeedback } from '@/game/haptics';
import { PALETTE } from '@/game/pieces';
import { loadBestScore, saveBestScore } from '@/game/storage';

import { Block, EmptyCell, PieceView } from './block';
import { COLORS } from './colors';

const BOARD_PAD = 6;
const USE_NATIVE_DRIVER = Platform.OS !== 'web';

interface Hover {
  row: number;
  col: number;
  valid: boolean;
}

interface Point {
  x: number;
  y: number;
}

export function GameScreen() {
  const { width, height } = useWindowDimensions();
  const boardOuter = Math.min(width - 24, height * 0.56, 460);
  const cell = Math.floor((boardOuter - BOARD_PAD * 2) / SIZE);
  const boardSize = cell * SIZE + BOARD_PAD * 2;
  const slotWidth = boardSize / TRAY_SIZE;
  const trayCell = Math.floor(Math.min(cell * 0.55, (slotWidth - 12) / 5));
  const slotHeight = trayCell * 5 + 16;
  // На тач-экранах поднимаем фигуру над пальцем, чтобы её было видно. Мышь ничего не закрывает.
  const lift = Platform.OS === 'web' ? 0 : cell * 1.2;

  const [game, setGame] = useState<GameState>(() => newGame(0));
  const [dragSlot, setDragSlot] = useState<number | null>(null);
  const [hover, setHover] = useState<Hover | null>(null);
  const [dragPos] = useState(() => new Animated.ValueXY());
  const [flash] = useState(() => new Animated.Value(0));
  const [toast] = useState(() => new Animated.Value(0));
  const [liftAnim] = useState(() => new Animated.Value(0));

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

  // Рекорд: загружаем при запуске, сохраняем при каждом улучшении.
  const bestLoaded = useRef(false);
  useEffect(() => {
    let cancelled = false;
    loadBestScore().then((stored) => {
      if (cancelled) return;
      bestLoaded.current = true;
      const current = gameRef.current.best;
      if (current > stored) {
        // Успели побить рекорд, пока он загружался.
        saveBestScore(current);
      } else if (stored > current) {
        setGame((g) => (stored > g.best ? { ...g, best: stored } : g));
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const best = game.best;
  useEffect(() => {
    if (bestLoaded.current && best > 0) saveBestScore(best);
  }, [best]);

  useEffect(() => {
    metricsRef.current = { cell, lift, trayCell, slotWidth, slotHeight };
  }, [cell, lift, trayCell, slotWidth, slotHeight]);

  const lastMove = game.lastMove;
  useEffect(() => {
    if (!lastMove) return;
    if (lastMove.lines > 0) {
      flash.setValue(1);
      Animated.timing(flash, { toValue: 0, duration: 380, useNativeDriver: USE_NATIVE_DRIVER }).start();
      toast.setValue(0);
      Animated.sequence([
        Animated.timing(toast, { toValue: 1, duration: 160, useNativeDriver: USE_NATIVE_DRIVER }),
        Animated.delay(650),
        Animated.timing(toast, { toValue: 0, duration: 300, useNativeDriver: USE_NATIVE_DRIVER }),
      ]).start();
    }
  }, [lastMove, flash, toast]);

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
      }
    }
    hoverRef.current = null;
    setHover(null);
    setDragSlot(null);
  };

  const canDrag = (slot: number) => !gameRef.current.over && gameRef.current.tray[slot] != null;

  const dragHandlers = (slot: number) => ({
    onStartShouldSetResponder: () => canDrag(slot),
    onMoveShouldSetResponder: () => canDrag(slot),
    onResponderTerminationRequest: () => false,
    onResponderGrant: (e: GestureResponderEvent) => {
      grab(slot, e.nativeEvent.pageX, e.nativeEvent.pageY);
      pickFeedback();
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
    const next = newGame(gameRef.current.best);
    gameRef.current = next;
    setGame(next);
  };

  const dragPiece = dragSlot !== null ? game.tray[dragSlot] : null;

  // Подсветка: куда встанет фигура и какие линии она очистит.
  const preview = new Set<number>();
  let previewLines = new Set<number>();
  if (dragPiece && hover?.valid) {
    for (const [r, c] of dragPiece.shape.cells) preview.add(index(hover.row + r, hover.col + c));
    previewLines = fullLines(stamp(game.board, dragPiece.shape, hover.row, hover.col, dragPiece.color)).cells;
  }
  const flashCells = new Set(game.lastMove?.cleared ?? []);

  const toastText = game.lastMove
    ? [
        `+${game.lastMove.points}`,
        game.lastMove.combo > 1 ? `Серия ×${game.lastMove.combo}` : null,
        game.lastMove.lines > 1 ? `${game.lastMove.lines} линии!` : null,
      ]
        .filter(Boolean)
        .join('  ·  ')
    : '';

  return (
    <View
      ref={rootRef}
      style={styles.root}
      onLayout={() =>
        rootRef.current?.measureInWindow((x, y) => {
          rootOrigin.current = { x, y };
        })
      }>
      <SafeAreaView style={styles.safe}>
        <View style={[styles.header, { width: boardSize }]}>
          <View>
            <Text style={styles.label}>РЕКОРД</Text>
            <Text style={styles.best}>{game.best}</Text>
          </View>
          <Text style={styles.score}>{game.score}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Новая игра"
            onPress={restart}
            style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}>
            <Text style={styles.iconButtonText}>↻</Text>
          </Pressable>
        </View>

        <View
          ref={boardRef}
          onLayout={() =>
            boardRef.current?.measureInWindow((x, y) => {
              boardOrigin.current = { x, y };
            })
          }
          style={[styles.board, { width: boardSize, height: boardSize, padding: BOARD_PAD }]}>
          {game.board.map((value, i) => {
            let content;
            if (dragPiece && previewLines.has(i)) {
              content = <Block size={cell} color={PALETTE[dragPiece.color]} />;
            } else if (dragPiece && preview.has(i)) {
              content = <Block size={cell} color={PALETTE[dragPiece.color]} opacity={0.5} />;
            } else if (value !== EMPTY) {
              content = <Block size={cell} color={PALETTE[value]} />;
            } else {
              content = <EmptyCell size={cell} />;
            }
            return (
              <View key={i} style={{ width: cell, height: cell }}>
                {content}
                {flashCells.has(i) && (
                  <Animated.View
                    pointerEvents="none"
                    style={[styles.flash, { borderRadius: cell * 0.2, opacity: flash }]}
                  />
                )}
              </View>
            );
          })}

          <Animated.View
            pointerEvents="none"
            style={[
              styles.toast,
              {
                opacity: toast,
                transform: [{ translateY: toast.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }],
              },
            ]}>
            <Text style={styles.toastText}>{toastText}</Text>
          </Animated.View>
        </View>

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
                  <View style={{ opacity: dragSlot === slot ? 0 : fits ? 1 : 0.35 }}>
                    <PieceView shape={piece.shape} cell={trayCell} color={PALETTE[piece.color]} />
                  </View>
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
            color={PALETTE[dragPiece.color]}
            opacity={hover?.valid ? 0.95 : 0.8}
          />
        </Animated.View>
      )}

      {game.over && (
        <View style={styles.overlay}>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Ходов больше нет</Text>
            <Text style={styles.label}>СЧЁТ</Text>
            <Text style={styles.cardScore}>{game.score}</Text>
            {game.score > 0 && game.score >= game.best ? (
              <Text style={styles.newBest}>Новый рекорд!</Text>
            ) : (
              <Text style={styles.cardBest}>Рекорд: {game.best}</Text>
            )}
            <Pressable
              accessibilityRole="button"
              onPress={restart}
              style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
              <Text style={styles.buttonText}>Играть снова</Text>
            </Pressable>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.background,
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
  label: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.2,
  },
  best: {
    color: COLORS.accent,
    fontSize: 18,
    fontWeight: '700',
  },
  score: {
    color: COLORS.text,
    fontSize: 44,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.board,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconButtonText: {
    color: COLORS.text,
    fontSize: 22,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.6,
  },
  board: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    backgroundColor: COLORS.board,
    borderRadius: 14,
  },
  flash: {
    position: 'absolute', left: 0, right: 0, top: 0, bottom: 0,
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
    color: COLORS.text,
    fontSize: 22,
    fontWeight: '800',
    backgroundColor: 'rgba(16,19,28,0.75)',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 12,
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
    position: 'absolute', left: 0, right: 0, top: 0, bottom: 0,
    backgroundColor: COLORS.overlay,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    backgroundColor: COLORS.board,
    borderRadius: 20,
    paddingVertical: 28,
    paddingHorizontal: 36,
    alignItems: 'center',
    gap: 6,
    minWidth: 260,
  },
  cardTitle: {
    color: COLORS.text,
    fontSize: 22,
    fontWeight: '800',
    marginBottom: 12,
  },
  cardScore: {
    color: COLORS.text,
    fontSize: 48,
    fontWeight: '800',
  },
  cardBest: {
    color: COLORS.textMuted,
    fontSize: 15,
    fontWeight: '600',
  },
  newBest: {
    color: COLORS.accent,
    fontSize: 16,
    fontWeight: '800',
  },
  button: {
    marginTop: 18,
    backgroundColor: COLORS.button,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 28,
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '700',
  },
});
