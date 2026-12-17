export function formatCount(count: number): string {
	return count.toLocaleString("en");
}

export function formatBytes(bytes: number): string {
	const units = ["bytes", "kB", "MB", "GB"];
	let value = bytes;
	let unit = 0;
	while (value >= 1000 && unit < units.length - 1) {
		value /= 1000;
		unit++;
	}
	return `${value.toFixed(unit < 2 ? 0 : 1)} ${units[unit]}`;
}
