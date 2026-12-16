export interface Air {
	/** Pascals. */
	pressure: number;
	/** Kilograms per cubic metre. */
	density: number;
	/** Speed of sound in metres per second. */
	sound: number;
}

const GAS = 287.053;

/** International Standard Atmosphere up to 47 km. */
export function atmosphere(altitude: number): Air {
	let temperature: number;
	let pressure: number;
	if (altitude < 11000) {
		temperature = 288.15 - 0.0065 * altitude;
		pressure = 101325 * Math.pow(temperature / 288.15, 5.25588);
	} else if (altitude < 20000) {
		temperature = 216.65;
		pressure = 22632.06 * Math.exp(-(altitude - 11000) / 6341.62);
	} else if (altitude < 32000) {
		temperature = 216.65 + 0.001 * (altitude - 20000);
		pressure = 5474.889 * Math.pow(temperature / 216.65, -34.1632);
	} else {
		temperature = 228.65 + 0.0028 * (Math.min(altitude, 47000) - 32000);
		pressure = 868.0187 * Math.pow(temperature / 228.65, -12.2011);
	}
	return { pressure, density: pressure / (GAS * temperature), sound: Math.sqrt(1.4 * GAS * temperature) };
}
