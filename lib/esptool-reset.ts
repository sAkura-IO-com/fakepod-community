import { HardReset, type Transport } from "esptool-js";

function sleep(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

/**
 * esptool-js 0.7.1 的 HardReset 只执行了 setRTS(false)，没有先拉低 EN（RTS），
 * 因此烧录完成后芯片不会复位，会停留在 flasher stub 中。
 * 这里补齐与上游一致的复位时序：先释放 IO0（DTR=false），再拉低并释放 EN。
 */
export class FixedHardReset extends HardReset {
  private readonly usbOtgMode: boolean;

  constructor(transport: Transport, usingUsbOtg = false) {
    super(transport, usingUsbOtg);
    this.usbOtgMode = usingUsbOtg;
  }

  override async reset() {
    await this.transport.setDTR(false);
    await this.transport.setRTS(true);
    if (this.usbOtgMode) {
      await sleep(200);
      await this.transport.setRTS(false);
      await sleep(200);
    } else {
      await sleep(100);
      await this.transport.setRTS(false);
    }
  }
}
