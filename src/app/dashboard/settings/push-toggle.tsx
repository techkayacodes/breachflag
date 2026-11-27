"use client";

import { useEffect, useState } from "react";
import { savePushSubscription } from "./alert-actions";

const KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;

function toBytes(base64: string): Uint8Array<ArrayBuffer> {
  const pad = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

type State = "loading" | "unsupported" | "ios-home" | "off" | "on" | "blocked" | "error" | "not-configured";

// Turns on browser and phone notifications for this device.
export function PushToggle() {
  const [state, setState] = useState<State>("loading");

  useEffect(() => {
    (async () => {
      if (!KEY) return setState("not-configured");
      const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
      const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone;
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) return setState(ios && !standalone ? "ios-home" : "unsupported");
      if (Notification.permission === "denied") return setState("blocked");
      const reg = await navigator.serviceWorker.getRegistration("/");
      const sub = await reg?.pushManager.getSubscription();
      setState(sub ? "on" : "off");
    })().catch(() => setState("error"));
  }, []);

  async function turnOn() {
    try {
      const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
      await navigator.serviceWorker.ready;
      const permission = await Notification.requestPermission();
      if (permission !== "granted") return setState(permission === "denied" ? "blocked" : "off");
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(KEY!) });
      const res = await savePushSubscription(sub.toJSON());
      setState(res.ok ? "on" : "error");
    } catch {
      setState("error");
    }
  }

  const MESSAGES: Partial<Record<State, string>> = {
    "not-configured": "Phone and browser alerts aren't switched on for BreachFlag yet.",
    unsupported: "This browser doesn't support notifications. Try Chrome, Edge, Firefox or Safari.",
    "ios-home": "On iPhone, first add BreachFlag to your Home Screen (Share, then Add to Home Screen), open it from there and come back to this page.",
    blocked: "Notifications are blocked for this site. Allow them in your browser settings, then reload.",
    error: "Something went wrong turning on notifications. Please try again.",
  };

  return (
    <div className="rounded-lg border border-zinc-800 p-4">
      <p className="font-medium">This device</p>
      <p className="mt-1 text-sm text-zinc-400">Get a notification on this computer or phone when a scan finds something new.</p>
      {state === "on" ? (
        <p className="mt-3 text-sm text-zinc-200">Notifications are on for this device.</p>
      ) : state === "off" ? (
        <button
          type="button"
          onClick={turnOn}
          className="mt-3 rounded-lg bg-white px-3 py-1.5 text-sm font-medium text-zinc-900 hover:bg-zinc-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 focus-visible:ring-offset-black"
        >
          Turn on notifications
        </button>
      ) : state === "loading" ? null : (
        <p className="mt-3 text-sm text-zinc-400" role="status">
          {MESSAGES[state]}
        </p>
      )}
    </div>
  );
}
