import { useId } from 'react'
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, LabelList, Legend, Line, LineChart, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import { chartTheme } from '@/components/shared/chartTheme'

export interface ChartSeries { key: string; label: string; color?: string }
export interface ChartProps {
  kind: 'area' | 'line' | 'bar' | 'hbar'
  data: Record<string, string | number>[]
  series: ChartSeries[]
  /** key of the category field (default "x") */
  xKey?: string
  format: (n: number) => string
  /** per-category colors (hbar single series) */
  colors?: string[]
  ariaLabel: string
  /** Single-series charts mark their latest point (area/line) or bar in the accent and dim the rest. Default true. */
  highlight?: boolean
  /** Round points on line charts. */
  dots?: boolean
}

/** Gold tag + ring on the highlighted data point (reads the theme accent, no glow). */
function PointTag({ cx, cy, text }: { cx?: number; cy?: number; text: string }) {
  if (cx == null || cy == null) return null
  const w = Math.max(44, text.length * 7.2 + 14)
  const left = cx - w + 14 // the tag ends at the point: the latest point sits at the right edge of the plot
  return (
    <g pointerEvents="none">
      <circle cx={cx} cy={cy} r={8} fill="var(--chart-1)" fillOpacity={0.18} />
      <circle cx={cx} cy={cy} r={4.5} fill="var(--card)" stroke="var(--chart-1)" strokeWidth={2} />
      <rect x={left} y={cy - 36} width={w} height={22} rx={6} fill="var(--chart-1)" />
      <text x={left + w / 2} y={cy - 21} textAnchor="middle" fontSize={12} fontWeight={700} fill="var(--primary-foreground)" style={{ fontVariantNumeric: 'tabular-nums' }}>{text}</text>
    </g>
  )
}

export default function Chart({ kind, data, series, xKey = 'x', format, colors, ariaLabel, highlight = true, dots = false }: ChartProps) {
  const uid = useId().replace(/:/g, '')
  const multi = series.length > 1
  const color = (i: number) => series[i].color ?? (i === 0 ? chartTheme.series : chartTheme.seriesAlt)
  const last = data.length - 1
  const tooltip = (
    <Tooltip
      contentStyle={chartTheme.tooltip.contentStyle}
      labelStyle={chartTheme.tooltip.labelStyle}
      itemStyle={chartTheme.tooltip.itemStyle}
      cursor={kind === 'bar' || kind === 'hbar' ? { fill: 'var(--chart-grid)' } : chartTheme.tooltip.cursor}
      formatter={(v, name) => [format(Number(v)), String(name)]}
      isAnimationActive={false}
    />
  )
  const legend = multi ? <Legend wrapperStyle={{ fontSize: 12, color: chartTheme.axis }} iconType="circle" iconSize={8} /> : null
  const grid = <CartesianGrid stroke={chartTheme.grid} vertical={false} />
  const margin = { top: 36, right: 12, bottom: 0, left: 0 }
  const xAxis = <XAxis dataKey={xKey} {...chartTheme.axisProps} interval="preserveStartEnd" minTickGap={24} tickMargin={8} tick={{ fill: chartTheme.axis, fontSize: 12 }} />
  const yAxis = <YAxis {...chartTheme.axisProps} width={48} tickFormatter={(v: number) => compact(v)} tick={{ fill: chartTheme.axis, fontSize: 12 }} />
  const mark = highlight && !multi && last >= 0
  const tag = mark ? (
    <ReferenceDot x={data[last][xKey]} y={Number(data[last][series[0].key])} ifOverflow="visible" shape={(p: { cx?: number; cy?: number }) => <PointTag cx={p.cx} cy={p.cy} text={format(Number(data[last][series[0].key]))} />} />
  ) : null

  let chart
  if (kind === 'hbar') {
    chart = (
      <BarChart data={data} layout="vertical" margin={{ top: 4, right: 56, bottom: 0, left: 8 }} barCategoryGap={8}>
        <CartesianGrid stroke={chartTheme.grid} horizontal={false} />
        <XAxis type="number" hide />
        <YAxis type="category" dataKey={xKey} {...chartTheme.axisProps} width={110} tick={{ fill: chartTheme.axis, fontSize: 12 }} />
        {tooltip}
        <Bar animationDuration={250} dataKey={series[0].key} name={series[0].label} radius={[0, 4, 4, 0]} fill={color(0)}>
          {colors && data.map((_, i) => <Cell key={i} fill={colors[i]} />)}
          <LabelList dataKey={series[0].key} position="right" formatter={(v) => format(Number(v))} fill="var(--foreground)" fontSize={12} />
        </Bar>
      </BarChart>
    )
  } else if (kind === 'bar') {
    chart = (
      <BarChart data={data} margin={{ ...margin, top: 12 }} barCategoryGap="22%">
        {grid}{xAxis}{yAxis}{tooltip}{legend}
        {series.map((s, i) => (
          <Bar key={s.key} animationDuration={250} dataKey={s.key} name={s.label} fill={color(i)} radius={[4, 4, 0, 0]}>
            {mark && i === 0 && data.map((_, j) => <Cell key={j} fill={j === maxIndex(data, s.key) ? chartTheme.series : chartTheme.dim} />)}
          </Bar>
        ))}
      </BarChart>
    )
  } else if (kind === 'line') {
    chart = (
      <LineChart data={data} margin={margin}>
        {grid}{xAxis}{yAxis}{tooltip}{legend}
        {series.map((s, i) => (
          <Line key={s.key} animationDuration={250} type="monotone" dataKey={s.key} name={s.label} stroke={color(i)} strokeWidth={chartTheme.strokeWidth}
            dot={dots ? { r: 3, fill: '#fff', stroke: color(i), strokeWidth: 1 } : false} activeDot={{ r: 5, fill: 'var(--card)', stroke: color(i), strokeWidth: 2 }} />
        ))}
        {tag}
      </LineChart>
    )
  } else {
    chart = (
      <AreaChart data={data} margin={margin}>
        <defs>
          {series.map((s, i) => (
            <linearGradient key={s.key} id={`${uid}-${i}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color(i)} stopOpacity={0.28} />
              <stop offset="100%" stopColor={color(i)} stopOpacity={0} />
            </linearGradient>
          ))}
        </defs>
        {grid}{xAxis}{yAxis}{tooltip}{legend}
        {series.map((s, i) => (
          <Area key={s.key} animationDuration={250} type="monotone" dataKey={s.key} name={s.label} stroke={color(i)} strokeWidth={chartTheme.strokeWidth} fill={`url(#${uid}-${i})`}
            dot={dots ? { r: 3, fill: '#fff', stroke: color(i), strokeWidth: 1 } : false} activeDot={{ r: 5, fill: 'var(--card)', stroke: color(i), strokeWidth: 2 }} />
        ))}
        {tag}
      </AreaChart>
    )
  }
  return (
    <div className="size-full" role="img" aria-label={ariaLabel}>
      <ResponsiveContainer width="100%" height="100%">{chart}</ResponsiveContainer>
    </div>
  )
}

function maxIndex(data: Record<string, string | number>[], key: string) {
  let m = 0
  data.forEach((d, i) => { if (Number(d[key]) >= Number(data[m][key])) m = i })
  return m
}

function compact(v: number) {
  const a = Math.abs(v)
  if (a >= 1_000_000_000) return `${+(v / 1_000_000_000).toFixed(1)}B`
  if (a >= 1_000_000) return `${+(v / 1_000_000).toFixed(1)}M`
  if (a >= 1_000) return `${+(v / 1_000).toFixed(0)}K`
  return String(v)
}
