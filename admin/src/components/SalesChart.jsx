import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { compactMoney, longDay, money, plural, shortDay } from '../utils/format'

// Chart colours: the store's accent for the one series; warm greys for the frame,
// one step off the white card, so the data is the only loud thing
const ACCENT = '#a8481f'
const GRID = '#ece6dc'
const AXIS = '#d2c9bc'
const TICK = '#6e665c'

function SalesTooltip({ active, payload }) {
  if (!active || !payload?.length) return null
  const { date, sales, orders } = payload[0].payload
  return (
    <div className='rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm shadow-lg shadow-ink/5'>
      <p className='text-xs text-muted'>{longDay(date)}</p>
      <p className='mt-1 flex items-center gap-2'>
        <span className='inline-block w-3 h-0.5 rounded-full' style={{ background: ACCENT }} aria-hidden='true' />
        <span className='font-semibold text-ink'>{money(sales)}</span>
      </p>
      <p className='text-xs text-muted mt-0.5'>{plural(orders, 'order')}</p>
    </div>
  )
}

// Sales for each day of the period: one series, so no legend; the card's title names it
function SalesChart({ daily }) {
  return (
    <div className='h-64 sm:h-72 -ml-2'>
      <ResponsiveContainer width='100%' height='100%'>
        <AreaChart data={daily} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke={GRID} strokeWidth={1} />
          <XAxis
            dataKey='date'
            tickFormatter={shortDay}
            tick={{ fill: TICK, fontSize: 12 }}
            axisLine={{ stroke: AXIS }}
            tickLine={false}
            minTickGap={28}
            tickMargin={8}
          />
          <YAxis
            tickFormatter={compactMoney}
            tick={{ fill: TICK, fontSize: 12 }}
            axisLine={false}
            tickLine={false}
            width={60}
            allowDecimals={false}
          />
          <Tooltip content={<SalesTooltip />} cursor={{ stroke: '#a89e91', strokeWidth: 1 }} isAnimationActive={false} />
          <Area
            type='monotone'
            dataKey='sales'
            name='Sales'
            stroke={ACCENT}
            strokeWidth={2}
            strokeLinejoin='round'
            strokeLinecap='round'
            fill={ACCENT}
            fillOpacity={0.1}
            dot={false}
            activeDot={{ r: 5, fill: ACCENT, stroke: '#ffffff', strokeWidth: 2 }}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}

export default SalesChart
