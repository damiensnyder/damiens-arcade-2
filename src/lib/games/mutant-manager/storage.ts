// Saves in the browser. Careers and playbooks grow past what localStorage holds, so they live in IndexedDB: one record a
// career, and a short one beside it for the list of saves. The settings are small and stay in localStorage.

import type { TeamSize } from './parts.js';
import type { Career, Phase } from './career/types.js';
import { upgradeCareer, type SavedCareer } from './career/upgrade.js';
import type { SavedPlaybook } from './plays/playbooks.js';
import type { LeagueId } from './teams/leagues.js';
import type { Mutant } from './parts.js';

/** What the list of saves shows of a career. */
export interface CareerEntry {
	id: string;
	name: string | null;
	openedAt: number;
	city: string;
	league: LeagueId;
	size: TeamSize;
	year: number;
	phase: Phase;
	week: number;
	/** In the semifinals or the final. */
	playoffRound: number;
	record: { wins: number; losses: number; place: number } | null;
}

export interface PracticeTeam {
	id: string;
	name: string;
	mutants: Mutant[];
}
/** What practice keeps for each number of players. */
export interface PracticeData {
	size: TeamSize;
	books: SavedPlaybook[];
	teams: PracticeTeam[];
	/** Who and what was last picked for each side. */
	team: { O: string; D: string };
	book: { O: string; D: string };
	yardsToGo: number;
}

const NAME = 'mutant-manager';
const VERSION = 1;
type Store = 'careers' | 'entries' | 'practice';

let opened: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
	return (opened ??= new Promise((resolve, reject) => {
		const request = indexedDB.open(NAME, VERSION);
		request.onupgradeneeded = () => {
			const db = request.result;
			db.createObjectStore('careers', { keyPath: 'id' });
			db.createObjectStore('entries', { keyPath: 'id' });
			db.createObjectStore('practice', { keyPath: 'size' });
		};
		request.onsuccess = () => {
			// another tab with a newer version of the game may need to change the database
			request.result.onversionchange = () => request.result.close();
			resolve(request.result);
		};
		request.onerror = () => {
			opened = null;
			reject(request.error);
		};
	}));
}

async function transact<T>(
	stores: Store[],
	mode: IDBTransactionMode,
	run: (store: (name: Store) => IDBObjectStore) => IDBRequest<T> | void
): Promise<T | undefined> {
	const db = await open();
	return new Promise((resolve, reject) => {
		const t = db.transaction(stores, mode);
		const request = run((name) => t.objectStore(name));
		t.oncomplete = () => resolve(request ? request.result : undefined);
		t.onerror = t.onabort = () => reject(t.error);
	});
}

export async function listCareers(): Promise<CareerEntry[]> {
	const entries = await transact<CareerEntry[]>(['entries'], 'readonly', (store) =>
		store('entries').getAll()
	);
	return entries!.sort((a, b) => b.openedAt - a.openedAt);
}

export async function loadCareer(id: string): Promise<Career | undefined> {
	const saved = await transact<SavedCareer | undefined>(['careers'], 'readonly', (store) =>
		store('careers').get(id)
	);
	return saved && upgradeCareer(saved);
}

/** Rejects when the browser has no room left. */
export async function saveCareer(career: Career, entry: CareerEntry): Promise<void> {
	await transact(['careers', 'entries'], 'readwrite', (store) => {
		store('careers').put(career);
		store('entries').put(entry);
	});
}

export async function deleteCareer(id: string): Promise<void> {
	await transact(['careers', 'entries'], 'readwrite', (store) => {
		store('careers').delete(id);
		store('entries').delete(id);
	});
}

export const loadPractice = (size: TeamSize) =>
	transact<PracticeData | undefined>(['practice'], 'readonly', (store) =>
		store('practice').get(size)
	);

export async function savePractice(data: PracticeData): Promise<void> {
	await transact(['practice'], 'readwrite', (store) => {
		store('practice').put(data);
	});
}

// ---------- settings

export type FieldView = 'basic' | 'top' | '3d';
export interface Settings {
	field: FieldView;
	/** Whether plays have to be picked before the clock runs out. */
	playClock: boolean;
	/** Whether a game ends early once a team is far enough ahead. */
	mercyRule: boolean;
}

const SETTINGS = 'mutant-manager-settings';
const DEFAULTS: Settings = { field: '3d', playClock: false, mercyRule: true };

export function loadSettings(): Settings {
	try {
		return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(SETTINGS) ?? '{}') };
	} catch {
		return DEFAULTS;
	}
}

export function saveSettings(settings: Settings): void {
	try {
		localStorage.setItem(SETTINGS, JSON.stringify(settings));
	} catch {
		// no room, or not allowed: they last until the page is closed
	}
}
