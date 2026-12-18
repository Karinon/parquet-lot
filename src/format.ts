export function formatCount(count: number): string {
	return count.toLocaleString("en");
}

export function formatBytes(bytes: number): string {
	const units = ["bytes", "kB", "MB", "GB", "TB", "PB"];
	let value = bytes;
	let unit = 0;
	while (value >= 1000 && unit < units.length - 1) {
		value /= 1000;
		unit++;
	}
	return `${value.toFixed(unit < 2 ? 0 : 1)} ${units[unit]}`;
}

/** Percentage of a share between 0 and 1. */
export function formatShare(share: number): string {
	if (share > 0 && share < 0.001) return "less than 0.1%";
	return share.toLocaleString("en", {
		style: "percent",
		maximumFractionDigits: 1,
	});
}
