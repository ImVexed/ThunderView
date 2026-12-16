import air from '#lib/generated/air.json';
import airRadars from '#lib/generated/airRadars.json';
import ground from '#lib/generated/ground.json';
import groundRadars from '#lib/generated/groundRadars.json';
import meta from '#lib/generated/meta.json';
import missiles from '#lib/generated/missiles.json';
import sams from '#lib/generated/sams.json';

export const load = () => ({
	version: meta.version,
	counts: { ground: ground.length, air: air.length, sams: sams.length, groundRadars: groundRadars.length, airRadars: airRadars.length, missiles: missiles.length }
});
