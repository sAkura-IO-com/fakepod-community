export function isWebSerialSupported() {
  return typeof navigator !== "undefined" && "serial" in navigator;
}

export function describeSerialPort(port: SerialPort) {
  const info = port.getInfo();
  const vid = info.usbVendorId;
  const pid = info.usbProductId;
  if (vid !== undefined && pid !== undefined) {
    return `VID 0x${vid.toString(16).toUpperCase()} · PID 0x${pid.toString(16).toUpperCase()}`;
  }
  return "串口设备";
}

export function describeSerialError(error: unknown, fallback: string) {
  if (error instanceof DOMException) {
    switch (error.name) {
      case "NetworkError":
        return "串口设备已断开";
      case "InvalidStateError":
        return "串口已打开或被其他页面占用";
      case "NotFoundError":
        return "未找到串口设备";
      case "SecurityError":
        return "无法访问串口，请确认通过 HTTPS 访问";
    }
  }
  return error instanceof Error && error.message ? error.message : fallback;
}
