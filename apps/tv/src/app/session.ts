import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState, type AppStateStatus } from "react-native";
import {
  addPhoneLinkRequestListener,
  respondPhoneLink,
  stopPhoneLinkServer,
} from "phone-link";
import {
  TimerEngine,
  validatePolicy,
  type AllowlistEntry,
  type TimerEvent,
  type TimerSnapshot,
  type TimerPolicy,
} from "@littleplay/core";
import { openLittlePlayDb, type AppDatabase } from "../data/openDb";
import { loadStore, saveTimer } from "../data/timerStore";
import type { AllowlistRepository } from "../data/allowlistRepo";
import { KV_KEYS, type SqliteKv } from "../data/sqliteKv";
import { addActivityResumeListener, deviceTime } from "../time/deviceTime";
import { handlePhoneRequest, phoneChannelId, type PhoneSignIn } from "../phone/linkHandler";
import { lookupOEmbed } from "../phone/oEmbed";
import { createPhoneCatalog } from "../phone/youtubeCatalog";
import { startPhoneLink } from "../phone/phoneLink";
import { phoneBackupEnabled, subscriptionsEnabled } from "../subscriptions/config";
import { filterPresetEntries } from "../subscriptions/catalog";
import { restoreShows, toBackupShows } from "../subscriptions/backup";
import type { BackupAccess } from "../subscriptions/useBackup";
import { basicPolicyKey, cyclePolicy, enrollmentKey, hasFreeTrial, readLocal, type AccessCheck } from "../subscriptions/access";
import { loadCursor, saveCursor as saveAllowlistCursor } from "../player/cursorStore";

export type WizardStep = "tour" | "timerSetup" | null;

export type AppSession = {
  showTour: boolean;
  engine: TimerEngine;
  kv: SqliteKv;
  allowlist: AllowlistRepository;
  firstTickDone: boolean;
};

function shouldPersistTick(event: TimerEvent, firstTickDone: boolean): boolean {
  if (event.kind === "PhaseChanged") return true;
  return !firstTickDone;
}

export function createSession(): AppSession {
  const db: AppDatabase = openLittlePlayDb();
  const loaded = loadStore(db.kv);
  const engine = new TimerEngine(loaded.timer);
  return {
    showTour: loaded.showTour,
    engine,
    kv: db.kv,
    allowlist: db.allowlist,
    firstTickDone: false,
  };
}

export type ContentRoute = "choose" | null;

export type SessionApi = BackupAccess & {
  snapshot: TimerSnapshot | null;
  bootError: string | null;
  wizardStep: WizardStep;
  dismissTour: () => void;
  showSettings: boolean;
  contentRoute: ContentRoute;
  allowlistEntries: AllowlistEntry[];
  allowlistRepo: AllowlistRepository | null;
  kv: SqliteKv | null;
  tickNow: () => void;
  completeSetup: (watchMin: number, restMin: number) => string | null;
  confirmWatching: () => string | null;
  changePolicy: (watchMin: number, restMin: number) => string | null;
  resetCycle: () => string | null;
  openSettings: () => void;
  closeSettings: () => void;
  openChoose: () => void;
  closeContent: () => void;
  onPlaylistsUpdated: (entries: AllowlistEntry[]) => void;
  phoneUrl: string | null;
  phoneLinkOffline: boolean;
  bindPhoneSignIn: (value: PhoneSignIn | null) => void;
  bindPhonePlayback: (playback: PhonePlayback) => void;
  subscriptionAccess: (account: string | null, access: AccessCheck | null) => void;
  basicPolicy: TimerPolicy | null;
};

export type PhonePlayback = {
  currentId: () => string | null;
  tune: (entryId: string) => Promise<void>;
};

export function useAppSession(): SessionApi {
  const sessionRef = useRef<AppSession | null>(null);
  const [snapshot, setSnapshot] = useState<TimerSnapshot | null>(null);
  const [bootError, setBootError] = useState<string | null>(null);
  const [showTour, setShowTour] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [contentRoute, setContentRoute] = useState<ContentRoute>(null);
  const [allowlistEntries, setAllowlistEntries] = useState<AllowlistEntry[]>(
    [],
  );
  const [allowlistRepo, setAllowlistRepo] =
    useState<AllowlistRepository | null>(null);
  const [phoneUrl, setPhoneUrl] = useState<string | null>(null);
  const [phoneLinkOffline, setPhoneLinkOffline] = useState(false);
  const accessRef = useRef<{ account: string; check: AccessCheck | null } | null>(null);
  const [basicPolicy, setBasicPolicy] = useState<TimerPolicy | null>(null);
  const phoneLinkWanted = useRef(false);
  const phoneSignIn = useRef<PhoneSignIn | null>(null);
  const bindPhoneSignIn = useCallback((value: PhoneSignIn | null) => {
    phoneSignIn.current = value;
  }, []);
  const phonePlaybackRef = useRef<PhonePlayback | null>(null);
  const changePolicyRef = useRef<(watchMin: number, restMin: number) => string | null>(
    () => "Not ready",
  );

  const subscriptionAccess = useCallback((account: string | null, check: AccessCheck | null) => {
    accessRef.current = account ? { account, check } : null;
  }, []);

  const catalogAvailable = useCallback(() => {
    if (!subscriptionsEnabled) return true;
    const session = sessionRef.current;
    if (!session || !session.kv.get(enrollmentKey)) return true;
    return hasFreeTrial(accessRef.current?.check ?? null, deviceTime());
  }, []);

  const persistAll = useCallback(() => {
    const session = sessionRef.current;
    if (!session) return;
    saveTimer(session.kv, session.engine.persisted());
  }, []);

  const applyEvent = useCallback(
    (event: TimerEvent, persist: boolean) => {
      const session = sessionRef.current;
      if (!session) return;
      setSnapshot(event.snapshot);
      if (persist) persistAll();
    },
    [persistAll],
  );

  const publishPhoneLink = useCallback(() => {
    const session = sessionRef.current;
    if (!session || !phoneLinkWanted.current) return;
    if (AppState.currentState !== "active") {
      stopPhoneLinkServer();
      return;
    }
    try {
      const url = startPhoneLink(session.kv);
      setPhoneUrl(url);
      setPhoneLinkOffline(url == null);
    } catch {
      setPhoneUrl(null);
      setPhoneLinkOffline(true);
    }
  }, []);

  const tickNow = useCallback(() => {
    const session = sessionRef.current;
    if (!session) return;
    const now = deviceTime();
    const event = session.engine.tick(now);
    const persist = shouldPersistTick(event, session.firstTickDone);
    session.firstTickDone = true;
    applyEvent(event, persist);
  }, [applyEvent]);

  useEffect(() => {
    try {
      const session = createSession();
      sessionRef.current = session;
      setShowTour(session.showTour);
      const now = deviceTime();
      const event = session.engine.tick(now);
      session.firstTickDone = true;
      setSnapshot(event.snapshot);
      setAllowlistEntries(session.allowlist.list());
      setAllowlistRepo(session.allowlist);
      if (subscriptionsEnabled) {
        setBasicPolicy(readLocal(session.kv, basicPolicyKey) ?? event.snapshot.policy);
      }
      persistAll();
    } catch (err) {
      setBootError(err instanceof Error ? err.message : String(err));
    }
  }, [persistAll]);

  useEffect(() => {
    const sub = addPhoneLinkRequestListener((event) => {
      void (async () => {
        const session = sessionRef.current;
        try {
          if (!session) {
            respondPhoneLink(
              event.id,
              503,
              JSON.stringify({ error: "Not ready" }),
            );
            return;
          }
          const result = await handlePhoneRequest(
            session.allowlist,
            {
              method: event.method,
              route: event.route,
              body: event.body,
              entryId: event.entryId,
            },
            {
              signIn: phoneSignIn.current,
              phoneBackupEnabled,
              now: Date.now(), lookup: lookupOEmbed, catalog: createPhoneCatalog(),
              catalogOnly: () => subscriptionsEnabled && Boolean(session.kv.get(enrollmentKey)),
              catalogAvailable,
            },
            {
              snapshot: () => {
                const snap = session.engine.snapshot(deviceTime());
                const policy = (subscriptionsEnabled && session.kv.get(enrollmentKey)
                  ? readLocal<TimerPolicy>(session.kv, basicPolicyKey)
                  : null) ?? snap.policy;
                const cursorId = loadCursor(session.kv)?.entryId ?? null;
                const liveId = phonePlaybackRef.current?.currentId() ?? null;
                return {
                  phase: snap.phase,
                  watchMin: Math.round(policy.watchDurationMs / 60_000),
                  restMin: Math.round(policy.restDurationMs / 60_000),
                  remainingMs: snap.remainingMs,
                  currentId: phoneChannelId(snap.phase, liveId, cursorId),
                };
              },
              tune: async (entryId) => {
                const playback = phonePlaybackRef.current;
                if (!playback) throw new Error("Not ready");
                await playback.tune(entryId);
              },
              saveCursor: (entryId) => {
                saveAllowlistCursor(session.kv, { entryId, index: 0 });
              },
              changePolicy: (watchMin, restMin) =>
                changePolicyRef.current(watchMin, restMin),
            },
          );
          respondPhoneLink(event.id, result.status, result.body);
          if (result.changed) {
            setAllowlistEntries(session.allowlist.list());
          }
        } catch (err) {
          const notReady = err instanceof Error && err.message === "Not ready";
          respondPhoneLink(
            event.id,
            notReady ? 503 : 500,
            JSON.stringify({
              error: notReady ? "Not ready" : "Could not update the list.",
            }),
          );
        }
      })();
    });
    return () => {
      sub.remove();
      stopPhoneLinkServer();
    };
  }, []);

  const onSetup = snapshot?.phase === "Setup" && !showTour;

  useEffect(() => {
    if (!showSettings && !onSetup) return;
    phoneLinkWanted.current = true;
    publishPhoneLink();
  }, [showSettings, onSetup, allowlistRepo, publishPhoneLink]);

  useEffect(() => {
    const onResume = () => tickNow();
    const sub = addActivityResumeListener(onResume);
    const appSub = AppState.addEventListener(
      "change",
      (next: AppStateStatus) => {
        if (next === "active") {
          onResume();
          publishPhoneLink();
        } else if (next === "background") {
          stopPhoneLinkServer();
        }
      },
    );
    const interval = setInterval(() => {
      if (AppState.currentState === "active") tickNow();
    }, 1000);
    return () => {
      sub.remove();
      appSub.remove();
      clearInterval(interval);
    };
  }, [tickNow, publishPhoneLink]);

  const completeSetup = useCallback(
    (watchMin: number, restMin: number) => {
      const session = sessionRef.current;
      if (!session) return "Not ready";
      const now = deviceTime();
      const result = session.engine.completeSetup(
        {
          watchDurationMs: watchMin * 60_000,
          restDurationMs: restMin * 60_000,
        },
        now,
      );
      if (result.kind === "Rejected") {
        return result.error.kind === "PolicyOutOfRange"
          ? `Invalid ${result.error.field}`
          : result.error.kind;
      }
      if (subscriptionsEnabled && session.kv.get(enrollmentKey)) {
        session.kv.set(basicPolicyKey, JSON.stringify(result.event.snapshot.policy));
        setBasicPolicy(result.event.snapshot.policy);
      }
      applyEvent(result.event, true);
      return null;
    },
    [applyEvent],
  );

  const confirmWatching = useCallback(() => {
    const session = sessionRef.current;
    if (!session) return "Not ready";
    const enrolled = subscriptionsEnabled && Boolean(session.kv.get(enrollmentKey));
    const entries = session.allowlist.list();
    if ((enrolled ? catalogAvailable() ? filterPresetEntries(entries) : [] : entries).length === 0) {
      return "AllowlistEmpty";
    }
    const now = deviceTime();
    const snapshot = session.engine.snapshot(now);
    if (enrolled && snapshot.phase === "AwaitingConfirmation") {
      const basic = readLocal<TimerPolicy>(session.kv, basicPolicyKey) ?? snapshot.policy;
      if (!session.kv.get(basicPolicyKey)) session.kv.set(basicPolicyKey, JSON.stringify(basic));
      const access = accessRef.current;
      session.engine.changePolicy(
        access ? cyclePolicy(session.kv, access.account, access.check, basic, now) : basic,
        now,
      );
    }
    const result = session.engine.confirmWatching(now);
    if (result.kind === "Rejected") {
      return result.error.kind;
    }
    applyEvent(result.event, true);
    return null;
  }, [applyEvent]);

  const changePolicy = useCallback(
    (watchMin: number, restMin: number) => {
      const session = sessionRef.current;
      if (!session) return "Not ready";
      const policy = {
        watchDurationMs: watchMin * 60_000,
        restDurationMs: restMin * 60_000,
      };
      const now = deviceTime();
      if (subscriptionsEnabled && session.kv.get(enrollmentKey)) {
        if (session.engine.snapshot(now).phase === "Setup") return "Finish timer setup first.";
        const error = validatePolicy(policy);
        if (error) return `Invalid ${error.field}`;
        session.kv.set(basicPolicyKey, JSON.stringify(policy));
        setBasicPolicy(policy);
        return null;
      }
      const result = session.engine.changePolicy(policy, now);
      if (result.kind === "Rejected") {
        return result.error.kind === "PolicyOutOfRange"
          ? `Invalid ${result.error.field}`
          : result.error.kind;
      }
      applyEvent(result.event, true);
      return null;
    },
    [applyEvent],
  );
  changePolicyRef.current = changePolicy;

  const configured = snapshot != null && snapshot.phase !== "Setup";
  const watch = Math.round((snapshot?.policy.watchDurationMs ?? 0) / 60_000);
  const rest = Math.round((snapshot?.policy.restDurationMs ?? 0) / 60_000);
  const backupSettings = useMemo(() => configured
    ? { times: { watch, rest }, shows: toBackupShows(allowlistEntries) } : null,
  [configured, watch, rest, allowlistEntries]);
  const readSettings = useCallback<BackupAccess["readSettings"]>(() => {
    const session = sessionRef.current;
    const snap = session?.engine.snapshot(deviceTime());
    if (!session || !snap || snap.phase === "Setup") return null;
    return {
      times: {
        watch: Math.round(snap.policy.watchDurationMs / 60_000),
        rest: Math.round(snap.policy.restDurationMs / 60_000),
      },
      shows: toBackupShows(session.allowlist.list()),
    };
  }, []);
  const applyTimes = useCallback<BackupAccess["applyTimes"]>(
    ({ watch, rest }) => changePolicy(watch, rest), [changePolicy]);
  const applyShows = useCallback<BackupAccess["applyShows"]>((shows) => {
    const session = sessionRef.current;
    if (!session) return;
    session.allowlist.replaceAll(restoreShows(shows, session.allowlist.list(), Date.now()));
    setAllowlistEntries(session.allowlist.list());
  }, []);

  const bindPhonePlayback = useCallback((playback: PhonePlayback) => {
    phonePlaybackRef.current = playback;
  }, []);

  const resetCycle = useCallback(() => {
    const session = sessionRef.current;
    if (!session) return "Not ready";
    const result = session.engine.resetCycle(deviceTime());
    if (result.kind === "Rejected") return result.error.kind;
    applyEvent(result.event, true);
    return null;
  }, [applyEvent]);

  const closeSettings = useCallback(() => {
    setShowSettings(false);
    setContentRoute(null);
  }, []);

  const dismissTour = useCallback(() => {
    try {
      sessionRef.current?.kv.set(KV_KEYS.tourDismissed, "1");
    } catch {
      // A failed preference write should never block timer setup.
    }
    setShowTour(false);
  }, []);

  const effectiveWizard: WizardStep =
    snapshot?.phase !== "Setup" ? null : showTour ? "tour" : "timerSetup";

  return {
    snapshot,
    bootError,
    wizardStep: effectiveWizard,
    dismissTour,
    showSettings,
    contentRoute,
    allowlistEntries,
    allowlistRepo,
    kv: sessionRef.current?.kv ?? null,
    tickNow,
    completeSetup,
    confirmWatching,
    changePolicy,
    backupSettings,
    readSettings,
    applyTimes,
    applyShows,
    resetCycle,
    openSettings: () => {
      setShowSettings(true);
      setContentRoute(null);
    },
    closeSettings,
    openChoose: () => setContentRoute("choose"),
    closeContent: () => setContentRoute(null),
    onPlaylistsUpdated: (entries) => {
      setAllowlistEntries(entries);
      setContentRoute(null);
    },
    phoneUrl,
    phoneLinkOffline,
    bindPhoneSignIn,
    bindPhonePlayback,
    subscriptionAccess,
    basicPolicy,
  };
}
