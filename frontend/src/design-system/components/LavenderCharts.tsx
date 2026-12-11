import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Polygon, Rect, Text as SvgText } from 'react-native-svg';

import { useTheme } from '../theme/useTheme';
import { FontFamilies } from '../tokens';

export interface BarTrendDatum {
  label: string;
  value: number;
  highlight?: boolean;
}

/**
 * Pure SVG bar chart in Lavender Cloud palette:
 * Lavender baseline bars, Violet gradient/focus bar, Blush Pink peak bar.
 */
export function BarTrendChart({
  data,
  height = 148,
  unit = '',
}: {
  data: BarTrendDatum[];
  height?: number;
  unit?: string;
}) {
  const { colors } = useTheme();
  const maxVal = Math.max(1, ...data.map((d) => d.value));

  return (
    <View style={styles.barChartWrap}>
      <View style={[styles.barPlot, { height: height - 28 }]}>
        {data.map((item, idx) => {
          const ratio = Math.max(0.12, item.value / maxVal);
          const barColor = item.highlight
            ? colors.brandPink
            : idx === data.length - 1
              ? colors.brandPrimary
              : colors.brandLavender;
          return (
            <View key={item.label} style={styles.barCol}>
              <Text style={[styles.barValue, { color: colors.textMuted }]}>
                {item.value}
                {unit}
              </Text>
              <View style={[styles.barTrack, { backgroundColor: colors.progressTrack }]}>
                <View
                  style={[
                    styles.barFill,
                    {
                      height: `${Math.round(ratio * 100)}%`,
                      backgroundColor: barColor,
                    },
                  ]}
                />
              </View>
            </View>
          );
        })}
      </View>
      <View style={styles.labelsRow}>
        {data.map((item) => (
          <Text key={item.label} numberOfLines={1} style={[styles.barLabel, { color: colors.textSecondary }]}>
            {item.label}
          </Text>
        ))}
      </View>
    </View>
  );
}

/**
 * 5-axis Skill Radar Chart rendered strictly with Lavender Cloud palette strokes/fills.
 */
export function SkillRadarChart({
  axes,
  size = 240,
}: {
  axes: { label: string; value: number }[];
  size?: number;
}) {
  const { colors } = useTheme();
  const cx = size / 2;
  const cy = size / 2;
  const radius = size * 0.31;
  const count = Math.max(3, axes.length);

  const polar = (idx: number, r: number) => {
    const angle = (Math.PI * 2 * idx) / count - Math.PI / 2;
    return {
      x: cx + r * Math.cos(angle),
      y: cy + r * Math.sin(angle),
    };
  };

  const rings = [0.33, 0.66, 1];
  const dataPoints = axes
    .map((ax, i) => {
      const p = polar(i, (Math.max(10, Math.min(100, ax.value)) / 100) * radius);
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <View style={styles.radarWrap}>
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        {rings.map((level) => {
          const pts = axes
            .map((_, i) => {
              const p = polar(i, radius * level);
              return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
            })
            .join(' ');
          return (
            <Polygon
              key={level}
              points={pts}
              fill="none"
              stroke={colors.brandLavender}
              strokeOpacity={0.65}
              strokeWidth={1.2}
            />
          );
        })}

        {axes.map((_, i) => {
          const edge = polar(i, radius);
          return (
            <Line
              key={i}
              x1={cx}
              y1={cy}
              x2={edge.x}
              y2={edge.y}
              stroke={colors.brandLavender}
              strokeOpacity={0.5}
              strokeWidth={1}
            />
          );
        })}

        <Polygon
          points={dataPoints}
          fill={colors.brandPrimary}
          fillOpacity={0.28}
          stroke={colors.brandPrimary}
          strokeWidth={2.4}
        />

        {axes.map((ax, i) => {
          const pt = polar(i, (Math.max(10, Math.min(100, ax.value)) / 100) * radius);
          const lbl = polar(i, radius + 22);
          return (
            <React.Fragment key={ax.label}>
              <Rect x={0} y={0} width={0} height={0} />
              <Circle
                cx={pt.x}
                cy={pt.y}
                r={4.2}
                fill={colors.brandPink}
                stroke={colors.brandPrimary}
                strokeWidth={1.8}
              />
              <SvgText
                x={lbl.x}
                y={lbl.y + 4}
                fontSize={11}
                fontWeight="600"
                fill={colors.textPrimary}
                textAnchor="middle"
              >
                {ax.label}
              </SvgText>
            </React.Fragment>
          );
        })}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  barChartWrap: {
    width: '100%',
    gap: 8,
  },
  barPlot: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
  },
  barCol: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 6,
  },
  barValue: {
    fontFamily: FontFamilies.semibold,
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
  barTrack: {
    width: '72%',
    maxWidth: 28,
    flex: 1,
    borderRadius: 999,
    overflow: 'hidden',
    justifyContent: 'flex-end',
  },
  barFill: {
    width: '100%',
    borderRadius: 999,
  },
  labelsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  barLabel: {
    flex: 1,
    textAlign: 'center',
    fontFamily: FontFamilies.medium,
    fontSize: 11,
  },
  radarWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
