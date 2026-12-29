export function actionFields<T>(): any {
  const inner = new Proxy({}, { get: () => ({}) });
  return new Proxy({}, { get: () => inner });
}
