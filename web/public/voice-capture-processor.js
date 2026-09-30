class VoiceCaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.frameSize = Math.max(128, Math.round(sampleRate * 0.02));
    this.frame = new Float32Array(this.frameSize);
    this.offset = 0;
  }

  process(inputs) {
    const input = inputs[0]?.[0];
    if (!input) return true;

    let inputOffset = 0;
    while (inputOffset < input.length) {
      const count = Math.min(this.frameSize - this.offset, input.length - inputOffset);
      this.frame.set(input.subarray(inputOffset, inputOffset + count), this.offset);
      inputOffset += count;
      this.offset += count;
      if (this.offset === this.frameSize) {
        const completedFrame = this.frame;
        this.frame = new Float32Array(this.frameSize);
        this.offset = 0;
        this.port.postMessage(completedFrame, [completedFrame.buffer]);
      }
    }
    return true;
  }
}

registerProcessor('voice-capture-processor', VoiceCaptureProcessor);
