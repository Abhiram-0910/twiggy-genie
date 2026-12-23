/** Round limits between the lowest and the highest value: each one leaves something out and something in. */
export function stepsOf(values: number[], step: number): number[] {
  if (!values.length) return [];
  const [low, high] = [Math.min(...values), Math.max(...values)];
  const steps: number[] = [];
  for (let n = Math.floor(low / step) + 1; n * step < high; n += 1) steps.push(Number((n * step).toFixed(1)));
  return steps;
}
