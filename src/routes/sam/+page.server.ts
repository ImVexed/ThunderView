import sams from '#lib/generated/sams.json';
import type { Sam } from '#lib/model/types.ts';

export const load = () => ({ sams: sams as unknown as Sam[] });
