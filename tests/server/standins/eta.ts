// Stand-in until eta.ts is merged. Remove together with the vi.mock lines.
export const distanceKm = () => 5;
export const travelMinutes = () => 16;
export const etaMinutes = (prep: number[], travel: number) => Math.max(...prep) + travel;
export const deliveryPoint = () => ({ lat: 0, lng: 0, source: 'city_middle' as const });
