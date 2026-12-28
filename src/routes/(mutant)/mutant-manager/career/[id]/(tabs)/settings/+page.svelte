<script lang="ts">
	import { calendarYear } from '$lib/games/mutant-manager/career/types.js';
	import { exportCareer } from '$lib/games/mutant-manager/files/career.js';
	import { game } from '$lib/games/mutant-manager/state.svelte.js';
	import { download } from '$lib/games/mutant-manager/ui/download.js';
	import SettingsForm from '$lib/games/mutant-manager/ui/parts/SettingsForm.svelte';

	const career = $derived(game.career!);

	function exportIt() {
		const { name, city, year, size } = career;
		const title = `${name ?? city} ${calendarYear(year)} ${size}v${size} career`;
		download(title, exportCareer(career, game.shelf!.books));
	}
</script>

<SettingsForm save={{ name: career.name, rename: (name) => game.rename(name), exportIt }} />
