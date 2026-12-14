import { useCallback, useEffect, useRef } from 'react';
import { USER_CONTENT_MESSAGE, isOpaqueSandboxEvent } from './sandbox';
const READY_MS = 8000;
/**
 * Talks to one sandboxed frame. Messages are accepted only from that frame's
 * window, and only when the browser reports an opaque origin.
 * postMessage uses "*" because an opaque origin does not match the https origin.
 */
export function useSandboxChannel(origin) {
    const frameRef = useRef(null);
    const pending = useRef(new Map());
    const ready = useRef(false);
    const waiters = useRef([]);
    const readyTimer = useRef(undefined);
    useEffect(() => {
        const jobs = pending.current;
        const queued = waiters.current;
        ready.current = false;
        const onMessage = (event) => {
            const frame = frameRef.current?.contentWindow ?? null;
            if (!isOpaqueSandboxEvent(event, frame))
                return;
            const data = event.data;
            if (!data || data.type !== USER_CONTENT_MESSAGE)
                return;
            if (data.action === 'ready') {
                ready.current = true;
                if (readyTimer.current)
                    clearTimeout(readyTimer.current);
                const waiting = queued.splice(0);
                waiting.forEach((fn) => fn());
                return;
            }
            if (typeof data.id !== 'string')
                return;
            const job = jobs.get(data.id);
            if (!job)
                return;
            jobs.delete(data.id);
            clearTimeout(job.timer);
            job.resolve(data);
        };
        window.addEventListener('message', onMessage);
        return () => {
            window.removeEventListener('message', onMessage);
            if (readyTimer.current)
                clearTimeout(readyTimer.current);
            for (const job of jobs.values()) {
                clearTimeout(job.timer);
                job.reject(new Error('Sandbox frame closed.'));
            }
            jobs.clear();
            queued.length = 0;
        };
    }, [origin]);
    const ask = useCallback((action, body) => {
        const frame = frameRef.current?.contentWindow;
        if (!origin || !frame)
            return Promise.reject(new Error('USER_CONTENT_ORIGIN is not set.'));
        const send = () => new Promise((resolve, reject) => {
            const id = crypto.randomUUID();
            const timer = setTimeout(() => {
                pending.current.delete(id);
                reject(new Error('User-content frame did not answer.'));
            }, READY_MS);
            pending.current.set(id, { resolve, reject, timer });
            frame.postMessage({ type: USER_CONTENT_MESSAGE, id, action, ...body }, '*');
        });
        if (ready.current)
            return send();
        try {
            frame.postMessage({ type: USER_CONTENT_MESSAGE, action: 'ping' }, '*');
        }
        catch (error) {
            return Promise.reject(error instanceof Error ? error : new Error('Sandbox post failed.'));
        }
        return new Promise((resolve, reject) => {
            readyTimer.current = setTimeout(() => {
                reject(new Error('User-content frame did not answer.'));
            }, READY_MS);
            waiters.current.push(() => {
                if (readyTimer.current)
                    clearTimeout(readyTimer.current);
                resolve();
            });
        }).then(send);
    }, [origin]);
    return { frameRef, ask };
}
