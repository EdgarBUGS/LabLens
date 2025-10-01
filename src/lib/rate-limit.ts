// Simple in-memory daily rate limiter for scans.
// Note: This limits per server instance. For production, use a shared store like Redis/Firestore.

type DailyCounts = {
	dateKey: string; // YYYY-MM-DD
	perUser: Map<string, number>;
	total: number;
};

export type RateLimitCheck = {
	allowed: boolean;
	reason?: string;
};

function getTodayKey(): string {
	const now = new Date();
	const year = now.getUTCFullYear();
	const month = String(now.getUTCMonth() + 1).padStart(2, '0');
	const day = String(now.getUTCDate()).padStart(2, '0');
	return `${year}-${month}-${day}`;
}

class DailyRateLimiter {
	private counts: DailyCounts;

	constructor() {
		this.counts = {
			dateKey: getTodayKey(),
			perUser: new Map<string, number>(),
			total: 0,
		};
	}

	private ensureToday(): void {
		const today = getTodayKey();
		if (this.counts.dateKey !== today) {
			this.counts = { dateKey: today, perUser: new Map(), total: 0 };
		}
	}

	public checkAndIncrement(userId: string, userDailyMax: number, globalDailyMax: number): RateLimitCheck {
		this.ensureToday();

		if (this.counts.total >= globalDailyMax) {
			return { allowed: false, reason: `Global daily scan limit reached (${globalDailyMax}/day).` };
		}

		const current = this.counts.perUser.get(userId) ?? 0;
		if (current >= userDailyMax) {
			return { allowed: false, reason: `You have reached your daily scan limit (${userDailyMax}/day).` };
		}

		this.counts.perUser.set(userId, current + 1);
		this.counts.total += 1;
		return { allowed: true };
	}

	public getStatsForUser(userId: string): { userCount: number; total: number; dateKey: string } {
		this.ensureToday();
		return {
			userCount: this.counts.perUser.get(userId) ?? 0,
			total: this.counts.total,
			dateKey: this.counts.dateKey,
		};
	}
}

// Singleton across hot reloads
const globalKey = '__lab_lens_daily_rate_limiter__';
// @ts-ignore
const existing: DailyRateLimiter | undefined = (global as any)[globalKey];
// @ts-ignore
export const dailyLimiter: DailyRateLimiter = existing ?? ((global as any)[globalKey] = new DailyRateLimiter());



