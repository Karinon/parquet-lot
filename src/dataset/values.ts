import { DataType } from "apache-arrow";

/** Plain data converted from Arrow, ready to be shown. */
export type Value =
	| null
	| string
	| number
	| bigint
	| boolean
	| Value[]
	| { [key: string]: Value };

export function isNested(
	value: Value,
): value is Value[] | { [key: string]: Value } {
	return typeof value === "object" && value !== null;
}

/** Converts an Arrow value, however deeply nested, into plain data. */
export function toValue(raw: unknown, type: DataType): Value {
	if (raw === null || raw === undefined) return null;
	if (DataType.isDictionary(type)) return toValue(raw, type.dictionary);
	if (DataType.isTimestamp(type) || DataType.isDate(type)) {
		return formatTime(Number(raw));
	}
	if (DataType.isStruct(type)) {
		const row = raw as Record<string, unknown>;
		return Object.fromEntries(
			type.children.map((field) => [
				field.name,
				toValue(row[field.name], field.type),
			]),
		);
	}
	if (DataType.isMap(type)) {
		const valueType = type.valueType;
		return Object.fromEntries(
			[...(raw as Iterable<[unknown, unknown]>)].map(([key, value]) => [
				String(key),
				toValue(value, valueType),
			]),
		);
	}
	if (DataType.isList(type) || DataType.isFixedSizeList(type)) {
		const itemType = type.valueType;
		return [...(raw as Iterable<unknown>)].map((item) =>
			toValue(item, itemType),
		);
	}
	if (raw instanceof Uint8Array) {
		return `${raw.byteLength.toLocaleString("en")} bytes of binary data`;
	}
	switch (typeof raw) {
		case "string":
		case "number":
		case "bigint":
		case "boolean":
			return raw;
		default:
			return String(raw);
	}
}

/** Formats UTC milliseconds as a date, plus the time unless it is midnight. */
function formatTime(milliseconds: number): string {
	const time = new Date(milliseconds);
	if (Number.isNaN(time.getTime())) return String(milliseconds);
	const [day = "", clock = ""] = time.toISOString().split("T");
	const shortClock = clock.replace(/(\.000)?Z$/, "");
	return shortClock === "00:00:00" ? day : `${day} ${shortClock}`;
}

/** One-line text for simple values and lists of them. */
export function formatValue(value: Value): string {
	if (value === null) return "";
	if (Array.isArray(value)) return value.map(formatValue).join(", ");
	if (typeof value === "object") return JSON.stringify(value);
	return String(value);
}
