// Local stand-in for the host's private SDK: answers from fake data in memory.
import { QueryClient } from "@tanstack/react-query";
import { fakeCall } from "./fake";
export const spaceQueryClient = new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } } });
export function useSpaceViewer(): void {}
export function setFailureNoticeText(_f: () => string): void {}
export function createActionClient<T>(): any {
  return new Proxy({}, { get: (_t, name: string) => (args: any) => fakeCall(name, args) });
}
export type ApiResponse<_A, _K> = any;
export type ApiRequest<_A, _K> = any;
