<script lang="ts">
	interface Props {
		label: string;
		checked: boolean;
		disabled?: boolean;
		onchange: (checked: boolean) => void;
	}
	let { label, checked, disabled = false, onchange }: Props = $props();
</script>

<label>
	<input
		type="checkbox"
		{checked}
		{disabled}
		onchange={(e) => {
			const now = e.currentTarget.checked;
			e.currentTarget.checked = checked;
			onchange(now);
		}}
	/>
	{label}
</label>

<style>
	label {
		display: inline-flex;
		flex: none;
		align-items: center;
		gap: 7px;
		height: 34px;
		white-space: nowrap;
		cursor: pointer;
	}

	input {
		width: 19px;
		height: 19px;
		margin: 0;
	}
</style>
