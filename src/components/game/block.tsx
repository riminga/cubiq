import { StyleSheet, View } from 'react-native';

import type { Shape } from '@/game/pieces';

import { COLORS } from './colors';

interface BlockProps {
  size: number;
  color: string;
  opacity?: number;
}

/** Один блок: скруглённый квадрат с бликом сверху. */
export function Block({ size, color, opacity = 1 }: BlockProps) {
  const radius = Math.max(3, size * 0.2);
  return (
    <View style={{ width: size, height: size, padding: Math.max(1, size * 0.04), opacity }}>
      <View style={[styles.body, { backgroundColor: color, borderRadius: radius }]}>
        <View style={[styles.shine, { borderRadius: radius * 0.6 }]} />
        <View style={[styles.shade, { borderBottomLeftRadius: radius, borderBottomRightRadius: radius }]} />
      </View>
    </View>
  );
}

export function EmptyCell({ size }: { size: number }) {
  return (
    <View style={{ width: size, height: size, padding: Math.max(1, size * 0.04) }}>
      <View style={[styles.empty, { borderRadius: Math.max(3, size * 0.2) }]} />
    </View>
  );
}

interface PieceViewProps {
  shape: Shape;
  cell: number;
  color: string;
  opacity?: number;
}

export function PieceView({ shape, cell, color, opacity }: PieceViewProps) {
  return (
    <View style={{ width: shape.cols * cell, height: shape.rows * cell }}>
      {shape.cells.map(([r, c]) => (
        <View key={`${r}:${c}`} style={{ position: 'absolute', left: c * cell, top: r * cell }}>
          <Block size={cell} color={color} opacity={opacity} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  body: {
    flex: 1,
    overflow: 'hidden',
  },
  shine: {
    position: 'absolute',
    left: '14%',
    right: '14%',
    top: '10%',
    height: '26%',
    backgroundColor: 'rgba(255,255,255,0.28)',
  },
  shade: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: '18%',
    backgroundColor: 'rgba(0,0,0,0.18)',
  },
  empty: {
    flex: 1,
    backgroundColor: COLORS.emptyCell,
  },
});
