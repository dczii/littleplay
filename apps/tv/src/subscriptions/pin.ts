import {
  emptyLockout, hashPin, PinGate, PIN_DK_LENGTH, PIN_ITERATIONS, PIN_PATTERN,
  PIN_SALT_LENGTH, type PinLockout,
} from "@littleplay/core";
import { Buffer } from "buffer";
import { getRandomBytes } from "expo-crypto";
import type { SqliteKv } from "../data/sqliteKv";
import { deviceTime } from "../time/deviceTime";

type StoredPin = {
  salt: string;
  hash: string;
  iterations: number;
  lockout: PinLockout;
};

export const LOCAL_PARENT_PIN_OWNER = "local-parent";

const pinKey = (userId: string) => `parent.pin.${userId}`;
const pending = new Map<string, symbol>();
const retryMessage = "A PIN check is in progress. Try again in a moment.";

export function hasParentPin(kv: SqliteKv, userId: string): boolean {
  return kv.get(pinKey(userId)) !== null;
}

export async function setParentPin(kv: SqliteKv, userId: string, pin: string): Promise<string | null> {
  if (!userId || !PIN_PATTERN.test(pin)) return "Enter four digits.";
  if (pending.has(userId)) return retryMessage;
  if (hasParentPin(kv, userId)) return "This account already has a PIN on this device.";
  const attempt = Symbol();
  pending.set(userId, attempt);
  try {
    const record = await hashPin(pin, getRandomBytes(PIN_SALT_LENGTH));
    if (pending.get(userId) !== attempt) return "PIN setup was canceled.";
    const value: StoredPin = {
      salt: Buffer.from(record.salt).toString("base64"),
      hash: Buffer.from(record.hash).toString("base64"),
      iterations: record.iterations,
      lockout: emptyLockout(),
    };
    kv.set(pinKey(userId), JSON.stringify(value));
    return null;
  } finally {
    if (pending.get(userId) === attempt) pending.delete(userId);
  }
}

export async function unlockParentPin(kv: SqliteKv, userId: string, pin: string): Promise<string | null> {
  if (pending.has(userId)) return retryMessage;
  const key = pinKey(userId);
  const saved = kv.get(key);
  if (!saved) return "Set up a parent PIN first.";
  const attempt = Symbol();
  pending.set(userId, attempt);
  try {
    const stored = JSON.parse(saved) as StoredPin;
    const salt = Buffer.from(stored.salt, "base64");
    const hash = Buffer.from(stored.hash, "base64");
    if (
      salt.length !== PIN_SALT_LENGTH || hash.length !== PIN_DK_LENGTH ||
      stored.iterations !== PIN_ITERATIONS || !Number.isInteger(stored.lockout?.failedAttempts)
    ) return "Recover your parent PIN using Google.";
    const gate = new PinGate({ salt, hash, iterations: stored.iterations }, stored.lockout);
    const result = await gate.verify(pin, deviceTime());
    if (pending.get(userId) !== attempt || kv.get(key) !== saved) return "Your PIN changed. Try again.";
    kv.set(key, JSON.stringify({ ...stored, lockout: gate.lockout() }));
    if (result.kind === "Ok") return null;
    if (result.error.kind === "LockedOut") {
      return `Try again in ${Math.ceil(result.error.remainingMs / 1000)} seconds.`;
    }
    return "Incorrect PIN. Try again.";
  } catch {
    return "Could not verify the PIN. Try again or recover it using Google.";
  } finally {
    if (pending.get(userId) === attempt) pending.delete(userId);
  }
}

export function clearParentPin(kv: SqliteKv, userId: string): void {
  pending.delete(userId);
  kv.delete(pinKey(userId));
}
