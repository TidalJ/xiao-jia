/* Types only: the shape of the host's action builder, enough to check the client without the host. */
export interface Ctx { [k: string]: any }
export type ActionsModule = Record<string, unknown>;
export const defineAction = (a: any): any => a;
export const z: any = null;
