export interface TextPart {
	text: string;
	changed: boolean;
}

/**
 * Splits a text into parts that also occur in another one, in the same order,
 * and parts that do not. Only whole words and numbers are compared.
 */
export function findTextChanges(text: string, before: string): TextPart[] {
	// Words are at even positions, what separates them at odd ones.
	const tokens = text.split(/([\s._/-]+)/);
	const words = tokens.filter((_, index) => index % 2 === 0);
	const shared = findShared(words, before.split(/[\s._/-]+/));

	const parts: TextPart[] = [];
	tokens.forEach((token, index) => {
		const isChanged = (position: number) => !shared.has(position / 2);
		// A separator belongs to a change if the words on both sides do.
		const changed =
			index % 2 === 0
				? isChanged(index)
				: isChanged(index - 1) && isChanged(index + 1);
		const last = parts.at(-1);
		if (last?.changed === changed) last.text += token;
		else parts.push({ text: token, changed });
	});
	return parts;
}

/** Positions of the words that form the longest common subsequence. */
function findShared(words: string[], before: string[]): Set<number> {
	// lengths[i][j] is the length for the words from i and j on.
	const lengths = Array.from({ length: words.length + 1 }, () =>
		new Array<number>(before.length + 1).fill(0),
	);
	const at = (i: number, j: number) => lengths[i]?.[j] ?? 0;
	for (let i = words.length - 1; i >= 0; i--) {
		for (let j = before.length - 1; j >= 0; j--) {
			const row = lengths[i];
			if (!row) continue;
			row[j] =
				words[i] === before[j]
					? at(i + 1, j + 1) + 1
					: Math.max(at(i + 1, j), at(i, j + 1));
		}
	}
	const shared = new Set<number>();
	for (let i = 0, j = 0; i < words.length && j < before.length; ) {
		if (words[i] === before[j]) {
			shared.add(i);
			i++;
			j++;
		} else if (at(i + 1, j) >= at(i, j + 1)) i++;
		else j++;
	}
	return shared;
}
