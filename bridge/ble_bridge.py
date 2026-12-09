import asyncio
import json
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

from bleak import BleakClient, BleakScanner

HOST = "127.0.0.1"
PORT = 8082


class BleManager:
    def __init__(self) -> None:
        self.loop = asyncio.new_event_loop()
        self.thread = threading.Thread(target=self._run_loop, daemon=True)
        self.thread.start()
        self.clients: dict[str, BleakClient] = {}
        self.device_names: dict[str, str] = {}
        self.notifications: list[dict] = []
        self.next_notif_id = 1
        self.lock = threading.Lock()

    def _run_loop(self) -> None:
        asyncio.set_event_loop(self.loop)
        self.loop.run_forever()

    def run(self, coro, timeout: float = 25.0):
        fut = asyncio.run_coroutine_threadsafe(coro, self.loop)
        return fut.result(timeout=timeout)

    async def scan(self, timeout: float = 5.0) -> list[dict]:
        found = await BleakScanner.discover(timeout=timeout, return_adv=True)
        results = []
        for address, (dev, adv) in found.items():
            name = (adv.local_name or dev.name or "").strip()
            rssi = adv.rssi if adv.rssi is not None else -100
            service_uuids = list(adv.service_uuids or [])
            mfg = {
                f"0x{k:04X}": v.hex().upper()
                for k, v in (adv.manufacturer_data or {}).items()
            }
            if name:
                self.device_names[address] = name
            results.append(
                {
                    "address": address,
                    "name": name or "(Unnamed BLE Device)",
                    "hasName": bool(name),
                    "rssi": rssi,
                    "serviceUuids": service_uuids,
                    "manufacturerData": mfg,
                }
            )
        # Sort: named devices first, then strongest signal (highest RSSI)
        results.sort(key=lambda d: (not d["hasName"], -d["rssi"]))
        return results

    def _record_notification(self, address: str, char_uuid: str, data: bytearray) -> None:
        hex_str = " ".join(f"{b:02X}" for b in data)
        with self.lock:
            item = {
                "id": self.next_notif_id,
                "address": address,
                "deviceName": self.device_names.get(address, address),
                "charUuid": char_uuid,
                "payloadHex": hex_str,
                "timestamp": int(time.time() * 1000),
            }
            self.next_notif_id += 1
            self.notifications.append(item)
            if len(self.notifications) > 200:
                self.notifications = self.notifications[-200:]

    async def connect(self, address: str, name_hint: str = "") -> dict:
        if name_hint:
            self.device_names[address] = name_hint
        existing = self.clients.get(address)
        if existing and existing.is_connected:
            try:
                await existing.disconnect()
            except Exception:
                pass

        client = BleakClient(address, timeout=15.0)
        await client.connect()
        self.clients[address] = client

        services_out = []
        battery = 100
        auto_service = None
        auto_write = None
        auto_notify = None
        auto_write_no_resp = False

        for svc in client.services:
            svc_uuid = str(svc.uuid).lower()
            is_std = (
                svc_uuid.startswith("00001800")
                or svc_uuid.startswith("00001801")
                or svc_uuid.startswith("0000180a")
                or svc_uuid.startswith("0000180f")
            )
            chars_out = []
            for ch in svc.characteristics:
                ch_uuid = str(ch.uuid).lower()
                props = list(ch.properties or [])
                ch_entry: dict = {"uuid": ch_uuid, "properties": props}

                if "read" in props and (
                    svc_uuid.startswith("0000180a")
                    or svc_uuid.startswith("0000180f")
                    or not is_std
                ):
                    try:
                        val = await client.read_gatt_char(ch.uuid)
                        if len(val) > 0:
                            ch_entry["valueHex"] = " ".join(f"{b:02X}" for b in val)
                            try:
                                decoded = val.decode("utf-8").strip("\x00 ")
                                if decoded and all(32 <= ord(c) < 127 for c in decoded):
                                    ch_entry["valueText"] = decoded
                            except Exception:
                                pass
                            if "2a19" in ch_uuid:
                                battery = int(val[0])
                    except Exception:
                        pass

                chars_out.append(ch_entry)

                if not is_std and auto_write is None and (
                    "write" in props or "write-without-response" in props
                ):
                    auto_service = svc_uuid
                    auto_write = ch_uuid
                    auto_write_no_resp = (
                        "write" not in props and "write-without-response" in props
                    )

                if not is_std and ("notify" in props or "indicate" in props):
                    if auto_notify is None:
                        auto_notify = ch_uuid
                    try:
                        def make_cb(addr=address, cu=ch_uuid):
                            return lambda _sender, data: self._record_notification(addr, cu, data)

                        await client.start_notify(ch.uuid, make_cb())
                    except Exception:
                        pass

            services_out.append({"uuid": svc_uuid, "characteristics": chars_out})

        return {
            "ok": True,
            "address": address,
            "name": self.device_names.get(address, address),
            "connected": client.is_connected,
            "battery": battery,
            "services": services_out,
            "autoServiceUuid": auto_service,
            "autoWriteCharUuid": auto_write,
            "autoNotifyCharUuid": auto_notify,
            "autoWriteWithoutResponse": auto_write_no_resp,
        }

    async def disconnect(self, address: str) -> dict:
        client = self.clients.pop(address, None)
        if client and client.is_connected:
            await client.disconnect()
        return {"ok": True, "address": address}

    async def read(self, address: str, char_uuid: str) -> dict:
        client = self.clients.get(address)
        if not client or not client.is_connected:
            client = BleakClient(address, timeout=12.0)
            await client.connect()
            self.clients[address] = client
        val = await client.read_gatt_char(char_uuid)
        hex_str = " ".join(f"{b:02X}" for b in val)
        text = None
        try:
            decoded = val.decode("utf-8").strip("\x00 ")
            if decoded and all(32 <= ord(c) < 127 for c in decoded):
                text = decoded
        except Exception:
            pass
        return {"ok": True, "valueHex": hex_str, "valueText": text}

    async def write(
        self,
        address: str,
        char_uuid: str,
        hex_str: str,
        write_without_response: bool = False,
    ) -> dict:
        client = self.clients.get(address)
        if not client or not client.is_connected:
            # Attempt transparent reconnect
            client = BleakClient(address, timeout=12.0)
            await client.connect()
            self.clients[address] = client

        cleaned = "".join(c for c in hex_str if c in "0123456789abcdefABCDEF")
        if len(cleaned) == 0 or len(cleaned) % 2 != 0:
            raise ValueError("Invalid hex payload length")
        payload = bytes.fromhex(cleaned)
        await client.write_gatt_char(
            char_uuid, payload, response=not write_without_response
        )
        return {
            "ok": True,
            "payloadHex": " ".join(f"{b:02X}" for b in payload),
        }

    def get_notifications(self, since: int) -> list[dict]:
        with self.lock:
            return [n for n in self.notifications if n["id"] > since]


MANAGER = BleManager()


class Handler(BaseHTTPRequestHandler):
    def log_message(self, format: str, *args) -> None:
        return

    def _send_json(self, status: int, body: dict) -> None:
        raw = json.dumps(body, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def do_OPTIONS(self) -> None:
        self._send_json(200, {"ok": True})

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        qs = parse_qs(parsed.query)
        try:
            if parsed.path == "/health":
                self._send_json(
                    200,
                    {
                        "ok": True,
                        "backend": "windows-winrt-bleak",
                        "connectedCount": sum(
                            1 for c in MANAGER.clients.values() if c.is_connected
                        ),
                    },
                )
            elif parsed.path == "/scan":
                timeout = float(qs.get("timeout", ["5"])[0])
                timeout = max(2.0, min(timeout, 15.0))
                devices = MANAGER.run(MANAGER.scan(timeout), timeout=timeout + 10.0)
                self._send_json(200, {"ok": True, "devices": devices})
            elif parsed.path == "/notifications":
                since = int(qs.get("since", ["0"])[0])
                items = MANAGER.get_notifications(since)
                self._send_json(200, {"ok": True, "items": items})
            else:
                self._send_json(404, {"ok": False, "error": "Not found"})
        except Exception as exc:
            self._send_json(500, {"ok": False, "error": str(exc)})

    def do_POST(self) -> None:
        parsed = urlparse(self.path)
        try:
            length = int(self.headers.get("Content-Length", "0"))
            raw = self.rfile.read(length) if length > 0 else b"{}"
            body = json.loads(raw.decode("utf-8"))
            if parsed.path == "/connect":
                res = MANAGER.run(
                    MANAGER.connect(
                        body["address"], body.get("name", "")
                    ),
                    timeout=25.0,
                )
                self._send_json(200, res)
            elif parsed.path == "/disconnect":
                res = MANAGER.run(MANAGER.disconnect(body["address"]), timeout=10.0)
                self._send_json(200, res)
            elif parsed.path == "/read":
                res = MANAGER.run(
                    MANAGER.read(body["address"], body["charUuid"]),
                    timeout=15.0,
                )
                self._send_json(200, res)
            elif parsed.path == "/write":
                res = MANAGER.run(
                    MANAGER.write(
                        body["address"],
                        body["charUuid"],
                        body["hex"],
                        bool(body.get("writeWithoutResponse", False)),
                    ),
                    timeout=15.0,
                )
                self._send_json(200, res)
            else:
                self._send_json(404, {"ok": False, "error": "Not found"})
        except Exception as exc:
            self._send_json(500, {"ok": False, "error": str(exc)})


if __name__ == "__main__":
    print(f"LoveIn Local Windows BLE Bridge listening on http://{HOST}:{PORT}", flush=True)
    server = ThreadingHTTPServer((HOST, PORT), Handler)
    server.serve_forever()
