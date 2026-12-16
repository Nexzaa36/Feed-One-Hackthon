import { EventEmitter } from 'node:events';

const bus = new EventEmitter();
bus.setMaxListeners(200);

export function publishLiveEvent(type, payload = {}) {
  bus.emit('rescue-event', {
    type,
    payload,
    timestamp: new Date().toISOString(),
  });
}

export function subscribeLiveEvents(listener) {
  bus.on('rescue-event', listener);
  return () => {
    bus.off('rescue-event', listener);
  };
}
