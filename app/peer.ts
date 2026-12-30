import type { Seat } from './duel';
import { direct } from './protocol';
import type { Frame } from './protocol';

// No microphone, camera or media tracks. Only the two authenticated room seats
// can exchange the offer and answer. The game also works without a data channel.
export function connectPeer(id: string, seat: Seat, match: number, receive: (frame: Frame) => void) {
  const pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.cloudflare.com:3478' }] });
  let channel: RTCDataChannel | undefined;
  let local: string | undefined;
  let remote = false;
  let delivered = false;
  let closed = false;

  function close() {
    closed = true;
    channel?.close();
    pc.close();
  }
  function attach(data: RTCDataChannel) {
    if (channel || data.label !== 'controls') {
      data.close();
      return;
    }
    channel = data;
    data.onmessage = event => {
      if (closed || typeof event.data !== 'string' || event.data.length > 512) return;
      let raw: unknown;
      try {
        raw = JSON.parse(event.data);
      } catch {
        return;
      }
      const message = direct.safeParse(raw);
      if (message.success && message.data.match === match) receive(message.data.frame);
    };
  }
  async function describe() {
    await pc.setLocalDescription();
    if (pc.iceGatheringState !== 'complete') {
      await new Promise<void>(resolve => {
        const timer = setTimeout(resolve, 1600);
        pc.onicegatheringstatechange = () => {
          if (pc.iceGatheringState === 'complete') {
            clearTimeout(timer);
            resolve();
          }
        };
      });
    }
    if (!closed) local = pc.localDescription?.sdp;
  }
  if (seat === 0) {
    attach(pc.createDataChannel('controls', { ordered: false }));
    void describe().catch(close);
  } else pc.ondatachannel = event => attach(event.channel);

  return {
    id, close,
    get connected() {
      return !closed && channel?.readyState === 'open' && pc.connectionState !== 'disconnected';
    },
    acknowledge() {
      delivered = true;
    },
    signal() {
      if (closed || !local || local.length > 12288) return;
      if (this.connected) return { id, open: true };
      if (!delivered) return { id, sdp: local, open: false };
    },
    accept(sdp?: string) {
      if (!sdp || remote || closed) return;
      remote = true;
      void pc.setRemoteDescription({ type: seat === 0 ? 'answer' : 'offer', sdp })
        .then(() => seat === 1 ? describe() : undefined).catch(close);
    },
    send(frame: Frame) {
      if (!channel || !this.connected || channel.bufferedAmount > 16384) return;
      try {
        channel.send(JSON.stringify({ match, frame }));
      } catch {
        close();
      }
    }
  };
}
