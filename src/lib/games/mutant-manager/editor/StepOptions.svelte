<!-- What can be chosen about one step, as a sentence. -->
<script lang="ts">
	import { aimAt, aimCounting, counted, half, numberOf, shiftArea, targetOf } from '../plays/edit.js';
	import type { Path } from '../plays/edit.js';
	import { fromLeft, idsOf, maxX, round1, type ManStep, type Step, type StepKind } from '../plays/model.js';
	import type { PlayerId } from '../sim/play.js';
	import IconButton from '../ui/parts/IconButton.svelte';
	import { samePath, type Editor } from './editor.svelte.js';
	import Pick from './Pick.svelte';
	import Tick from './Tick.svelte';

	interface Props {
		editor: Editor;
		step: Step;
		path: Path;
		/** Whether nothing comes after it. */
		last: boolean;
		disabled?: boolean;
	}
	let { editor, step, path, last, disabled = false }: Props = $props();

	const { atLine } = $derived(editor);
	const picked = $derived(samePath(editor.path, path));
	const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));

	const ORDINALS = ['1st', '2nd', '3rd', '4th', '5th'];
	const mates = $derived(
		idsOf(editor.play)
			.filter((id) => id !== editor.man)
			.map((id) => [id, 'No. ' + numberOf(id)] as const)
	);

	function change<K extends StepKind>(kind: K, how: (s: Extract<Step, { k: K }>) => void) {
		editor.changeStep(path, kind, how);
	}

	// ---------- routes and blocks

	const WAYS = [
		['auto', 'along the route'],
		[0, 'up'],
		[45, 'up-right'],
		[90, 'right'],
		[135, 'down-right'],
		[180, 'down'],
		[-135, 'down-left'],
		[-90, 'left'],
		[-45, 'up-left']
	] as const;
	const ways = $derived.by(() => {
		if (step.k !== 'route' || WAYS.some(([v]) => v === step.dir)) return WAYS;
		return [...WAYS, [step.dir, Math.round(step.dir as number) + '°'] as const];
	});

	const BLOCKS = [
		['way', 'nearest in a direction'],
		['count', 'count from the center'],
		['spot', 'nearest to point'],
		['lead', 'lead block']
	] as const;
	const defenders = $derived([
		...ORDINALS.map((nth, i) => ['L' + (i + 1), nth + ' to the left'] as const),
		...(step.k === 'block' && step.at === 'C' ? [['C', 'over the center'] as const] : []),
		...ORDINALS.map((nth, i) => ['R' + (i + 1), nth + ' to the right'] as const)
	]);

	function blockHow(how: (typeof BLOCKS)[number][0]) {
		const { at } = editor.where(path);
		change('block', (s) => {
			s.how = how;
			s.at ||= 'L1';
			if (how !== 'spot' || s.pt) return;
			const way = (s.dir * Math.PI) / 180;
			const max = maxX(editor.size) - 0.5;
			s.pt = [
				clamp(half(at[0] + Math.cos(way) * 2.5), -max, max),
				half(at[1] + Math.sin(way) * 2.5)
			];
		});
	}

	// ---------- passes

	const CONDITIONS = [
		['open', 'if open'],
		['pressured', 'if pressured'],
		['clear', 'if region clear'],
		['always', 'no matter what']
	] as const;

	function condition(i: number, cond: (typeof CONDITIONS)[number][0]) {
		const max = maxX(editor.size);
		change('pass', (s) => {
			const r = s.reads[i];
			r.cond = cond;
			if (cond === 'always') s.reads.length = i + 1;
			if (cond !== 'clear' || r.region) return;
			const [x] = editor.play.players[r.to].align;
			r.region = {
				x0: clamp(x - 4, 0.5 - max, max - 4.5),
				x1: clamp(x + 4, 4.5 - max, max - 0.5),
				y0: 2,
				y1: 9
			};
			r.open = {};
		});
		editor.read = i;
	}

	function readUp(i: number) {
		change('pass', ({ reads }) => {
			const [a, b] = [reads[i - 1], reads[i]];
			// the one he throws to no matter what stays last
			if (b.cond === 'always') [a.to, b.to] = [b.to, a.to];
			else [reads[i - 1], reads[i]] = [b, a];
		});
		editor.read = null;
	}

	function addRead() {
		change('pass', ({ reads }) => {
			const free = mates.find(([id]) => !reads.some((r) => r.to === id)) ?? mates[0];
			reads.push({ to: free[0], cond: 'open', region: null, open: {} });
		});
	}

	// ---------- options

	const branch = $derived(
		step.k !== 'option' ? 'nearest' : step.pick ? `take ${step.pick}` : step.who
	);
	const whose = $derived([
		['nearest', editor.side === 'O' ? 'nearest defender' : 'nearest opponent'],
		['any', editor.side === 'O' ? 'any defender' : 'any opponent'],
		...(atLine
			? [
					['take then', 'take first branch'],
					['take else', 'take second branch']
				]
			: [])
	] as [string, string][]);

	function ask(value: string) {
		change('option', (s) => {
			delete s.pick;
			if (value.startsWith('take ')) s.pick = value.slice(5) as 'then' | 'else';
			else s.who = value as 'nearest' | 'any';
			s.region ??= { x0: -4, x1: 4, y0: 0, y1: 6 };
		});
	}

	function frame(to: 'field' | 'me') {
		const [x, y] = editor.where(path).at;
		const by = to === 'me' ? -1 : 1;
		change('option', (s) => {
			if (s.frame === to) return;
			s.frame = to;
			if (s.region) s.region = shiftArea(s.region, by * x, by * y);
		});
	}

	// ---------- coverage

	const receivers = $derived.by(() => {
		if (step.k !== 'man') return [];
		const { offense } = editor;
		if (step.sw) {
			const men = counted(offense);
			return (['L', 'R'] as const).flatMap((side) =>
				ORDINALS.map((nth, i): [string, string] => {
					const man = men[side === 'L' ? i : men.length - 1 - i];
					const who = man ? ` (No. ${numberOf(man[0])})` : '';
					return [side + (i + 1), `${nth} from ${side === 'L' ? 'left' : 'right'}${who}`];
				})
			);
		}
		const men = fromLeft(offense);
		const middle = (men.length + 1) / 2;
		return [
			['point', 'nearest to point'] as [string, string],
			...men.map(([id], i): [string, string] => {
				const n = i + 1;
				const right = men.length - i;
				const place =
					n === middle
						? 'middle player'
						: n < middle
							? `${ORDINALS[i]} from left`
							: `${ORDINALS[right - 1]} from right`;
				return [n <= middle ? 'L' + n : 'R' + right, `${place} (No. ${numberOf(id)})`];
			})
		];
	});
	const covered = (s: ManStep) =>
		s.by === 'left' ? 'L' + s.n : s.by === 'right' ? 'R' + s.n : (s.by ?? '');

	function cover(value: string) {
		change('man', (s) => {
			if (value === 'point') {
				const id = targetOf(s, editor.offense);
				s.pt = id ? [...editor.offense.players[id].align] : [0, -5];
				s.by = 'point';
				return;
			}
			s.by = value[0] === 'L' ? 'left' : 'right';
			s.n = +value.slice(1);
		});
	}

	function passOff(on: boolean) {
		change('man', (s) => {
			const id = targetOf(s, editor.offense);
			s.sw = on;
			if (id && id !== editor.offense.ball)
				Object.assign(
					s,
					on ? aimCounting(id, editor.offense, true) : aimAt(id, editor.offense)
				);
		});
	}
</script>

{#snippet area(read: number | null)}
	<button
		class="chip"
		class:on={picked && editor.read === read}
		aria-pressed={picked && editor.read === read}
		onclick={() => editor.pickArea(path, read)}
	>
		select region
	</button>
{/snippet}

{#snippet coverage(s: Extract<Step, { k: 'man' | 'zone' }>)}
	<label>
		leverage
		<Pick
			label="Leverage"
			value={s.lev}
			options={[
				['', 'none'],
				['inside', 'inside'],
				['outside', 'outside']
			]}
			{disabled}
			onpick={(lev) => change(s.k, (q) => void (q.lev = lev))}
		/>
	</label>
	<Pick
		label="Depth"
		value={s.depth}
		options={[
			['press', 'press'],
			['under', 'underneath'],
			['off', 'off']
		]}
		{disabled}
		onpick={(depth) => change(s.k, (q) => void (q.depth = depth))}
	/>
	<Tick
		label="ignore handoffs"
		checked={!s.run}
		{disabled}
		onchange={(on) => change(s.k, (q) => void (q.run = !on))}
	/>
{/snippet}

{#if step.k === 'route'}
	{#if last}
		<Pick
			label="At the end"
			value={step.end}
			options={[
				['go', 'then keep going'],
				['sit', 'then stop'],
				['open', 'then find space']
			]}
			{disabled}
			onpick={(end) => change('route', (s) => void (s.end = end))}
		/>
	{/if}
	{#if step.end === 'go'}
		<Pick
			label="Direction"
			value={step.dir}
			options={ways}
			{disabled}
			onpick={(dir) => change('route', (s) => void (s.dir = dir))}
		/>
	{/if}
{/if}
{#if (step.k === 'route' || step.k === 'move') && step.pts.length && !atLine}
	<button class="chip" onclick={() => editor.removePoint(path)}>Remove last point</button>
{/if}

{#if step.k === 'block'}
	<Pick label="Whom" value={step.how} options={BLOCKS} {disabled} onpick={blockHow} />
	{#if step.how === 'count'}
		<Pick
			label="Which defender"
			value={step.at || 'L1'}
			options={defenders}
			{disabled}
			onpick={(at) => change('block', (s) => void (s.at = at))}
		/>
	{/if}
	{#if step.how === 'lead'}
		<span>for</span>
		<Pick
			label="For whom"
			value={step.to}
			options={[['', 'whoever has the ball'], ...mates]}
			{disabled}
			onpick={(to) => change('block', (s) => void (s.to = to))}
		/>
	{:else}
		<Pick
			label="How"
			value={step.mode}
			options={[
				['push', 'push'],
				['guard', 'guard']
			]}
			{disabled}
			onpick={(mode) => change('block', (s) => void (s.mode = mode))}
		/>
		<label>
			release after
			<input
				type="text"
				inputmode="decimal"
				value={step.release || ''}
				{disabled}
				onchange={(e) => {
					const v = parseFloat(e.currentTarget.value);
					const release = v > 0 && isFinite(v) ? round1(v) : 0;
					e.currentTarget.value = release ? String(release) : '';
					change('block', (s) => void (s.release = release));
				}}
			/>
			s
		</label>
	{/if}
{/if}

{#if step.k === 'handoff'}
	<span>to</span>
	<Pick
		label="To whom"
		value={step.to ?? ''}
		options={mates}
		{disabled}
		onpick={(to) => change('handoff', (s) => void (s.to = to as PlayerId))}
	/>
	<Tick
		label="fake the handoff"
		checked={step.fake}
		{disabled}
		onchange={(on) => change('handoff', (s) => void (s.fake = on))}
	/>
{/if}

{#if step.k === 'take'}
	<Tick
		label="wait here for it"
		checked={step.here}
		{disabled}
		onchange={(on) => change('take', (s) => void (s.here = on))}
	/>
{/if}

{#if step.k === 'wait'}
	<input
		type="number"
		aria-label="Seconds"
		value={step.t}
		step="0.1"
		min="0.1"
		{disabled}
		onchange={(e) => {
			const t = round1(Math.max(0.1, +e.currentTarget.value || 0));
			e.currentTarget.value = String(t);
			change('wait', (s) => void (s.t = t));
		}}
	/>
	<span>s</span>
{/if}

{#if step.k === 'pass'}
	<ol>
		{#each step.reads as r, i (i)}
			<li>
				<b>{i + 1}</b>
				<Pick
					label="Read {i + 1}"
					value={r.to}
					options={mates}
					{disabled}
					onpick={(to) => {
						change('pass', (s) => void (s.reads[i].to = to));
						editor.read = i;
					}}
				/>
				<Pick
					label="Throws to him"
					value={r.cond}
					options={atLine && !r.region ? CONDITIONS.filter(([c]) => c !== 'clear') : CONDITIONS}
					{disabled}
					onpick={(cond) => condition(i, cond)}
				/>
				{#if r.cond === 'clear' && !atLine}{@render area(i)}{/if}
				<span class="tools">
					{#if i}
						<IconButton small icon="up" label="Move up" {disabled} onclick={() => readUp(i)} />
					{/if}
					{#if !atLine}
						<IconButton
							small
							icon="cross"
							label="Remove read"
							onclick={() => {
								change('pass', (s) => void s.reads.splice(i, 1));
								editor.read = null;
							}}
						/>
					{/if}
				</span>
			</li>
		{/each}
		{#if !step.reads.some((r) => r.cond === 'always')}
			<li>
				{#if !atLine}<button class="chip" onclick={addRead}>+ read</button>{/if}
				<Tick
					label="then anyone open"
					checked={step.any || !step.reads.length}
					{disabled}
					onchange={(on) => change('pass', (s) => void (s.any = on))}
				/>
			</li>
		{/if}
	</ol>
{/if}

{#if step.k === 'option'}
	{#if !step.pick}<span>if</span>{/if}
	<Pick label="Who" value={branch} options={whose} {disabled} onpick={ask} />
	{#if step.pick}{:else if atLine}
		<span>in region</span>
	{:else}
		<label>
			in region, relative to
			<Pick
				label="Relative to"
				value={step.frame}
				options={[
					['field', 'field'],
					['me', 'self']
				]}
				onpick={frame}
			/>
		</label>
		{@render area(null)}
	{/if}
{/if}

{#if step.k === 'man'}
	<Pick label="Whom" value={covered(step)} options={receivers} {disabled} onpick={cover} />
	{#if step.by !== 'point' && step.by !== 'ball'}
		<Tick
			label="pass off as receivers cross"
			checked={!!step.sw}
			{disabled}
			onchange={passOff}
		/>
	{/if}
	{@render coverage(step)}
{/if}

{#if step.k === 'zone'}
	<Pick
		label="How"
		value={step.mode}
		options={[
			['follow', 'follow who enters'],
			['hold', 'cover while inside']
		]}
		{disabled}
		onpick={(mode) => change('zone', (s) => void (s.mode = mode))}
	/>
	{#if !atLine}{@render area(null)}{/if}
	{@render coverage(step)}
{/if}

{#if step.k === 'rush'}
	<Pick
		label="Side"
		value={step.dir}
		options={[
			['', 'either side'],
			['left', 'left side'],
			['right', 'right side']
		]}
		{disabled}
		onpick={(dir) => change('rush', (s) => void (s.dir = dir))}
	/>
{/if}

<style>
	span,
	label {
		white-space: nowrap;
		color: #d3dbe0;
	}

	.chip {
		height: 36px;
		padding: 0 13px;
		background: #3a4a56;
		font-size: 16px;
		font-weight: 600;
		line-height: 36px;
		white-space: nowrap;
	}

	.chip:hover {
		background: #4a5c69;
	}

	.chip.on {
		background: var(--yellow);
		color: var(--ink);
	}

	input {
		width: 62px;
		height: 34px;
		padding: 0 10px;
		background: #4a5c69;
		font-size: 16px;
	}

	ol {
		display: grid;
		flex-basis: 100%;
		gap: 6px;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		display: flex;
		align-items: center;
		gap: 6px;
	}

	li b {
		width: 12px;
		font-weight: 900;
	}

	.tools {
		display: flex;
		margin-left: auto;
	}
</style>
