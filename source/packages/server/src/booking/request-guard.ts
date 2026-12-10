import { createHmac, randomBytes } from "node:crypto";

const requestsPerHour = 5;
const hourMs = 60 * 60 * 1000;
const duplicateWindowMs = 10 * 60 * 1000;

export type GuardCheck = { ok: true } | { ok: false; error: "rate_limited" };

type Counter = { windowStart: number; count: number };
type Remembered<Receipt> = { at: number; receipt: Receipt };

export type RequestGuard<Receipt> = {
  /** Counts one booking request from the address; refused from the sixth in an hour. */
  checkRequest(address: string): GuardCheck;
  /** Counts one referral-code check from the address, with the same limit. */
  checkReferralCode(address: string): GuardCheck;
  /** The receipt of an identical request made within the last 10 minutes. */
  findDuplicate(fingerprint: string): Receipt | undefined;
  /** Remembers the receipt for the fingerprint for the duplicate window. */
  rememberReceipt(fingerprint: string, receipt: Receipt): void;
};

/**
 * The spam guard kept in the memory of the single replica (decision 13). The clock is
 * passed in. Addresses are hashed with a key that lives only in this process, so the
 * address is neither stored nor recoverable, and nothing here is logged.
 */
export function createRequestGuard<Receipt>(
  now: () => Date,
): RequestGuard<Receipt> {
  const key = randomBytes(32);
  const requests = new Map<string, Counter>();
  const codeChecks = new Map<string, Counter>();
  const receipts = new Map<string, Remembered<Receipt>>();

  function count(counters: Map<string, Counter>, address: string): GuardCheck {
    const time = now().getTime();
    for (const [id, counter] of counters) {
      if (time - counter.windowStart >= hourMs) counters.delete(id);
    }
    const id = createHmac("sha256", key).update(address).digest("hex");
    const counter = counters.get(id);
    if (!counter) {
      counters.set(id, { windowStart: time, count: 1 });
      return { ok: true };
    }
    if (counter.count >= requestsPerHour)
      return { ok: false, error: "rate_limited" };
    counter.count += 1;
    return { ok: true };
  }

  function forgetExpiredReceipts(time: number): void {
    for (const [id, remembered] of receipts) {
      if (time - remembered.at >= duplicateWindowMs) receipts.delete(id);
    }
  }

  return {
    checkRequest: (address) => count(requests, address),
    checkReferralCode: (address) => count(codeChecks, address),
    findDuplicate(fingerprint) {
      forgetExpiredReceipts(now().getTime());
      return receipts.get(fingerprint)?.receipt;
    },
    rememberReceipt(fingerprint, receipt) {
      const time = now().getTime();
      forgetExpiredReceipts(time);
      receipts.set(fingerprint, { at: time, receipt });
    },
  };
}
