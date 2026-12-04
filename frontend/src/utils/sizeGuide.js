// Body measurements for each size, in inches. A range is [from, to].
// Measure the body, not a garment.

const HOW_TO = {
  chest: 'Around the fullest part of your chest, under your arms.',
  bust: 'Around the fullest part of your bust.',
  waist: 'Around your natural waist, the narrowest part.',
  hip: 'Around the fullest part of your hips.',
  length: 'From the top of the shoulder down to where you want the hem.',
  shoulder: 'Across your back, from one shoulder point to the other.',
  inseam: 'From the top of your inner thigh down to your ankle.',
  height: 'Standing straight, without shoes.',
}

const LABELS = {
  age: 'Age (years)', chest: 'Chest', bust: 'Bust', waist: 'Waist', hip: 'Hip',
  length: 'Length', shoulder: 'Shoulder', inseam: 'Inseam', height: 'Height',
}

const SIZES = ['S', 'M', 'L', 'XL', 'XXL']

// columns: measurement names; rows: one list of values per size, in the same order
const CHARTS = {
  'Men-top': {
    columns: ['chest', 'shoulder', 'length'],
    rows: [[[36, 38], 17, 27], [[38, 40], 17.5, 28], [[40, 42], 18, 29], [[42, 44], 18.5, 30], [[44, 46], 19, 31]],
  },
  'Men-bottom': {
    columns: ['waist', 'hip', 'inseam'],
    rows: [[[28, 30], [36, 38], 30], [[30, 32], [38, 40], 31], [[32, 34], [40, 42], 32], [[34, 36], [42, 44], 32], [[36, 38], [44, 46], 33]],
  },
  'Women-top': {
    columns: ['bust', 'waist', 'length'],
    rows: [[[32, 33], [26, 27], 24], [[34, 35], [28, 29], 25], [[36, 37], [30, 31], 26], [[38, 40], [32, 34], 27], [[41, 43], [35, 37], 28]],
  },
  'Women-bottom': {
    columns: ['waist', 'hip', 'inseam'],
    rows: [[[26, 27], [35, 36], 29], [[28, 29], [37, 38], 29.5], [[30, 31], [39, 40], 30], [[32, 34], [41, 43], 30.5], [[35, 37], [44, 46], 31]],
  },
  Kids: {
    columns: ['age', 'height', 'chest'],
    rows: [[[4, 5], [41, 46], [22, 23]], [[6, 7], [46, 50], [24, 25]], [[8, 9], [50, 55], [26, 27]], [[10, 11], [55, 60], [28, 29]], [[12, 13], [60, 65], [30, 31]]],
  },
}

const chartKey = (category, subCategory) => {
  if (category === 'Kids') return 'Kids'
  const gender = category === 'Women' ? 'Women' : 'Men'
  return `${gender}-${subCategory === 'Bottomwear' ? 'bottom' : 'top'}`
}

const toCm = (inches) => Math.round(inches * 2.54)

const show = (value, unit, isMeasure) => {
  const one = (number) => (isMeasure && unit === 'cm' ? toCm(number) : number)
  return Array.isArray(value) ? `${one(value[0])}–${one(value[1])}` : String(one(value))
}

// The chart for a product, ready to show: column headings, a row per size and how to
// measure. Only the product's own sizes are listed, unless none of them is in the chart.
export const sizeChart = ({ category, subCategory, sizes }, unit = 'in') => {
  const chart = CHARTS[chartKey(category, subCategory)]
  const productSizes = sizes.map((entry) => entry.size)
  const allRows = chart.rows.map((values, index) => ({ size: SIZES[index], values }))
  const rows = allRows.some((row) => productSizes.includes(row.size))
    ? allRows.filter((row) => productSizes.includes(row.size))
    : allRows

  return {
    columns: chart.columns.map((key) => ({ key, label: key === 'age' ? LABELS.age : `${LABELS[key]} (${unit})` })),
    rows: rows.map((row) => ({
      size: row.size,
      values: row.values.map((value, index) => show(value, unit, chart.columns[index] !== 'age')),
    })),
    howTo: chart.columns.filter((key) => HOW_TO[key]).map((key) => [LABELS[key], HOW_TO[key]]),
  }
}

// What most reviewers said about the fit, or null without fit answers.
// fit is { small, true, large } counts from the reviews summary.
export const fitVerdict = (fit) => {
  if (!fit) return null
  const total = fit.small + fit.true + fit.large
  if (total === 0) return null
  const [top, count] = Object.entries(fit).sort((a, b) => b[1] - a[1] || (a[0] === 'true' ? -1 : 1))[0]
  const text = {
    true: 'Fits true to size',
    small: 'Runs small. Consider a size up.',
    large: 'Runs large. Consider a size down.',
  }[top]
  return { key: top, text, count, total }
}
