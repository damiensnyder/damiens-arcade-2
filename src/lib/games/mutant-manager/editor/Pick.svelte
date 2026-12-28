<!-- One of a few words, where only one can be true. -->
<script lang="ts" generics="T extends string | number">
	interface Props {
		label: string;
		value: T;
		options: readonly (readonly [value: T, text: string])[];
		disabled?: boolean;
		onpick: (value: T) => void;
	}
	let { label, value, options, disabled = false, onpick }: Props = $props();
</script>

<select
	aria-label={label}
	{disabled}
	value={String(value)}
	onchange={(e) => {
		const picked = options[e.currentTarget.selectedIndex][0];
		// it shows what the play says, which is the same as before if it can't be changed
		e.currentTarget.value = String(value);
		onpick(picked);
	}}
>
	{#each options as [v, text] (v)}
		<option value={String(v)} selected={v === value}>{text}</option>
	{/each}
</select>
