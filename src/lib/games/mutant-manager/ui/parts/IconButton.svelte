<script lang="ts">
	import type { ComponentProps } from 'svelte';
	import Icon from './Icon.svelte';

	interface Props {
		icon: ComponentProps<typeof Icon>['name'];
		label: string;
		small?: boolean;
		disabled?: boolean;
		onclick: () => void;
	}
	let { icon, label, small = false, disabled = false, onclick }: Props = $props();
</script>

<button class:small aria-label={label} title={label} {disabled} {onclick}>
	<Icon name={icon} size={small ? 18 : 22} />
</button>

<style>
	button {
		display: grid;
		flex: none;
		place-items: center;
		width: 46px;
		height: 46px;
		color: var(--muted);
	}

	button.small {
		width: 36px;
		height: 38px;
	}

	button:hover {
		background: var(--slate);
		color: #fff;
	}

	button:disabled {
		opacity: 0.3;
		pointer-events: none;
	}
</style>
