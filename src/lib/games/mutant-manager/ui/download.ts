/** Hands the player a file. */
export function download(name: string, text: string): void {
	const clean = name
		.replace(/[^\p{L}\p{N} ,._-]/gu, '')
		.replace(/ +/g, ' ')
		.trim();
	const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
	const link = document.createElement('a');
	link.href = url;
	link.download = clean + '.json';
	link.click();
	setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
