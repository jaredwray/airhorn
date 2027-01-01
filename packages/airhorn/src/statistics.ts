import type { AirhornSendType } from "./index.js";

/**
 * Configuration options for AirhornStatistics
 */
export type AirhornStatisticsOptions = {
	/** Whether statistics collection is enabled */
	enabled?: boolean;
	/** The maximum number of send statistics to keep. The default is 1000. */
	maxEntries?: number;
};

/**
 * Represents statistics for a single message send operation
 */
export type SendStatistic = {
	/** The recipient of the message */
	to: string;
	/** The sender of the message */
	from: string;
	/** The type of provider used for sending */
	providerType: AirhornSendType;
	/** The timestamp when the operation started */
	startTime: Date;
	/** The duration of the operation in milliseconds */
	duration: number;
	/** Whether the send operation was successful */
	success: boolean;
};

/** The number of entries in the slowest and the fastest lists */
const RANKED_ENTRIES = 10;

/**
 * Manages statistics for Airhorn message sending operations
 */
export class AirhornStatistics {
	/** The most recent send statistics, with the oldest first */
	private _executionTimes: SendStatistic[] = [];
	/** The maximum number of send statistics to keep */
	private _maxEntries: number = 1000;
	/** The slowest send statistics, with the slowest first */
	private _slowest: SendStatistic[] = [];
	/** The fastest send statistics, with the fastest first */
	private _fastest: SendStatistic[] = [];
	/** The number of successful sends */
	private _totalSendSuccesses: number = 0;
	/** The number of failed sends */
	private _totalSendFailures: number = 0;
	/** Sum of all execution times in milliseconds */
	private _totalExecutionTime: number = 0;
	/** Minimum execution time recorded in milliseconds */
	private _minExecutionTime: number | null = null;
	/** Maximum execution time recorded in milliseconds */
	private _maxExecutionTime: number | null = null;
	/** Whether statistics collection is enabled */
	private _enabled: boolean = false;

	/**
	 * Creates a new AirhornStatistics instance
	 * @param {AirhornStatisticsOptions} options - Configuration options for statistics collection
	 */
	constructor(options?: AirhornStatisticsOptions) {
		if (options?.enabled !== undefined) {
			this._enabled = options.enabled;
		}

		if (options?.maxEntries !== undefined) {
			this.maxEntries = options.maxEntries;
		}
	}

	/**
	 * Gets whether statistics collection is enabled
	 * @returns {boolean} True if statistics collection is enabled, false otherwise
	 */
	public get enabled(): boolean {
		return this._enabled;
	}

	/**
	 * Sets whether statistics collection is enabled
	 * @param enabled - Whether to enable statistics collection
	 */
	public set enabled(enabled: boolean) {
		this._enabled = enabled;
	}

	/**
	 * Gets the maximum number of send statistics to keep
	 * @returns {number} The maximum number of send statistics
	 */
	public get maxEntries(): number {
		return this._maxEntries;
	}

	/**
	 * Sets the maximum number of send statistics to keep.
	 * The oldest statistics go first. The totals do not change.
	 * @param maxEntries - A whole number that is 1 or more
	 */
	public set maxEntries(maxEntries: number) {
		if (!Number.isInteger(maxEntries) || maxEntries < 1) {
			throw new RangeError(
				"maxEntries must be a whole number that is 1 or more",
			);
		}

		this._maxEntries = maxEntries;
		this._executionTimes = this._executionTimes.slice(-maxEntries);
	}

	/**
	 * Gets the total number of send operations (successful + failed)
	 * @returns The total number of send operations
	 */
	public get totalSends(): number {
		return this._totalSendSuccesses + this._totalSendFailures;
	}

	/**
	 * Gets the total number of successful send operations
	 * @returns The number of successful sends
	 */
	public get totalSendSuccesses(): number {
		return this._totalSendSuccesses;
	}

	/**
	 * Gets the total number of failed send operations
	 * @returns The number of failed sends
	 */
	public get totalSendFailures(): number {
		return this._totalSendFailures;
	}

	/**
	 * Gets a copy of the most recent send statistics. `maxEntries` is the limit.
	 * @returns Array of send statistics, with the oldest first
	 */
	public get executionTimes(): SendStatistic[] {
		return [...this._executionTimes];
	}

	/**
	 * Calculates and returns the average execution time
	 * @returns The average execution time in milliseconds, or 0 if no entries exist
	 */
	public get averageExecutionTime(): number {
		if (this.totalSends === 0) {
			return 0;
		}
		return this._totalExecutionTime / this.totalSends;
	}

	/**
	 * Gets the minimum execution time recorded
	 * @returns The minimum execution time in milliseconds, or null if no entries exist
	 */
	public get minExecutionTime(): number | null {
		return this._minExecutionTime;
	}

	/**
	 * Gets the maximum execution time recorded
	 * @returns The maximum execution time in milliseconds, or null if no entries exist
	 */
	public get maxExecutionTime(): number | null {
		return this._maxExecutionTime;
	}

	/**
	 * Gets the sum of all execution times
	 * @returns The total execution time in milliseconds
	 */
	public get totalExecutionTime(): number {
		return this._totalExecutionTime;
	}

	/**
	 * Gets the 10 slowest send statistics
	 * @returns Array of the 10 slowest send statistics, sorted by duration descending
	 */
	public get slowestExecutionTimes(): SendStatistic[] {
		return [...this._slowest];
	}

	/**
	 * Gets the 10 fastest send statistics
	 * @returns Array of the 10 fastest send statistics, sorted by duration ascending
	 */
	public get fastestExecutionTimes(): SendStatistic[] {
		return [...this._fastest];
	}

	/**
	 * Records a new send statistic and updates statistics
	 * @param entry - The send statistic to record
	 */
	public submit(entry: SendStatistic): void {
		if (!this._enabled) {
			return;
		}

		this._executionTimes.push(entry);
		if (this._executionTimes.length > this._maxEntries) {
			this._executionTimes.shift();
		}

		this._slowest = [...this._slowest, entry]
			.sort((a, b) => b.duration - a.duration)
			.slice(0, RANKED_ENTRIES);
		this._fastest = [...this._fastest, entry]
			.sort((a, b) => a.duration - b.duration)
			.slice(0, RANKED_ENTRIES);

		if (entry.success) {
			this._totalSendSuccesses += 1;
		} else {
			this._totalSendFailures += 1;
		}

		this._totalExecutionTime += entry.duration;

		if (
			this._minExecutionTime === null ||
			entry.duration < this._minExecutionTime
		) {
			this._minExecutionTime = entry.duration;
		}

		if (
			this._maxExecutionTime === null ||
			entry.duration > this._maxExecutionTime
		) {
			this._maxExecutionTime = entry.duration;
		}
	}

	/**
	 * Clears all send statistics and resets related statistics
	 */
	public clearExecutionTimes(): void {
		this._executionTimes = [];
		this._slowest = [];
		this._fastest = [];
		this._totalSendSuccesses = 0;
		this._totalSendFailures = 0;
		this._totalExecutionTime = 0;
		this._minExecutionTime = null;
		this._maxExecutionTime = null;
	}

	/**
	 * Resets all statistics to their initial state
	 */
	public reset(): void {
		this.clearExecutionTimes();
	}
}
