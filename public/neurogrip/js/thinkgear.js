// NeuroSky ThinkGear serial protocol parser (TGAM module / MindWave Mobile).
// Packet: 0xAA 0xAA <length> <payload...> <checksum>, checksum = ~(sum of payload) & 0xFF.
// Raw EEG (code 0x80) arrives at 512 Hz as signed 16-bit big-endian values.

export const RAW_TO_UV = (1.8 / 4096 / 2000) * 1e6; // ADC counts -> microvolts (~0.22 uV)

export class ThinkGearParser {
  constructor({ onRaw, onPoorSignal, onAttention, onMeditation } = {}) {
    Object.assign(this, { onRaw, onPoorSignal, onAttention, onMeditation });
    this.state = 0;
    this.payload = [];
    this.len = 0;
    this.stats = { packets: 0, badChecksum: 0 };
  }

  push(bytes) {
    for (const b of bytes) this._byte(b);
  }

  _byte(b) {
    switch (this.state) {
      case 0: if (b === 0xaa) this.state = 1; break;
      case 1: this.state = b === 0xaa ? 2 : 0; break;
      case 2:
        if (b === 0xaa) break;                 // extra sync byte
        if (b > 169) { this.state = 0; break; } // invalid length
        this.len = b; this.payload = []; this.state = b === 0 ? 4 : 3;
        break;
      case 3:
        this.payload.push(b);
        if (this.payload.length === this.len) this.state = 4;
        break;
      case 4: {
        const sum = this.payload.reduce((a, c) => a + c, 0);
        if ((~sum & 0xff) === b) { this.stats.packets++; this._parse(this.payload); }
        else this.stats.badChecksum++;
        this.state = 0;
        break;
      }
    }
  }

  _parse(p) {
    let i = 0;
    while (i < p.length) {
      while (p[i] === 0x55) i++;               // EXCODE bytes (unused)
      const code = p[i++];
      if (code >= 0x80) {
        const vlen = p[i++];
        const v = p.slice(i, i + vlen);
        i += vlen;
        if (code === 0x80 && vlen === 2) {
          let raw = (v[0] << 8) | v[1];
          if (raw >= 32768) raw -= 65536;
          this.onRaw?.(raw * RAW_TO_UV);
        }
      } else {
        const v = p[i++];
        if (code === 0x02) this.onPoorSignal?.(v); // 0 = good contact, 200 = sensor off head
        else if (code === 0x04) this.onAttention?.(v);
        else if (code === 0x05) this.onMeditation?.(v);
      }
    }
  }
}

/** Web Serial connection (Chrome / Edge). MindWave Mobile and TGAM use 57600 baud. */
export class SerialSource {
  static supported() {
    return typeof navigator !== "undefined" && "serial" in navigator;
  }

  constructor(parser) {
    this.parser = parser;
    this.port = null;
    this.reader = null;
  }

  async connect(baudRate = 57600) {
    this.port = await navigator.serial.requestPort();
    await this.port.open({ baudRate });
    this._readLoop();
  }

  async _readLoop() {
    while (this.port?.readable) {
      this.reader = this.port.readable.getReader();
      try {
        for (;;) {
          const { value, done } = await this.reader.read();
          if (done) break;
          this.parser.push(value);
        }
      } catch (err) {
        console.warn("Serial read error", err);
        break;
      } finally {
        this.reader.releaseLock();
      }
    }
  }

  /** Send a one-letter command to the Arduino bridge (drives the servo hand). */
  async send(letter) {
    if (!this.port?.writable) return;
    const w = this.port.writable.getWriter();
    try { await w.write(new TextEncoder().encode(letter)); } finally { w.releaseLock(); }
  }

  async disconnect() {
    try { await this.reader?.cancel(); } catch { /* already closed */ }
    try { await this.port?.close(); } catch { /* already closed */ }
    this.port = null;
  }
}
