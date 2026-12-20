export function chatTimeoutMs(configured: unknown) {
  const value = Number(configured);
  return Number.isFinite(value) && value > 330_000 ? Math.floor(value) : 360_000;
}
