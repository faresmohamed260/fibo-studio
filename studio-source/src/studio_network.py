"""Opt-in access to Studio on one automatically detected private Windows LAN."""
import asyncio
from dataclasses import dataclass
from ipaddress import IPv4Address, IPv4Interface, IPv4Network
import json
import os
from pathlib import Path
import subprocess
import sys

from aiohttp import web
from studio_logging import event

from gemini_settings import can_manage
from studio_settings import SETTINGS_PATH, read_setting, write_setting

ROUTE = "/local/settings/network"
ACCESS = web.AppKey("network_access")
PRIVATE_RANGES = tuple(IPv4Network(s) for s in ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16"))
DISCOVERY = r"""
$ErrorActionPreference='Stop'
$physical=@(Get-NetAdapter -Physical | Where-Object Status -eq 'Up' | Select-Object -ExpandProperty InterfaceIndex)
$rows=@(foreach($c in Get-NetIPConfiguration){
 if($c.InterfaceIndex -notin $physical -or $c.NetProfile.NetworkCategory -ne 'Private' -or !$c.IPv4DefaultGateway){continue}
 foreach($a in $c.IPv4Address){
   if($a.AddressState -ne 'Preferred' -or $a.SkipAsSource){continue}
   foreach($g in $c.IPv4DefaultGateway){[pscustomobject]@{address=$a.IPAddress;prefix=$a.PrefixLength;gateway=$g.NextHop}}
 }
})
ConvertTo-Json -InputObject $rows -Compress
"""

def select_lan(rows):
    candidates = set()
    if not isinstance(rows, list):
        return None
    for row in rows:
        try:
            interface = IPv4Interface((row["address"], row["prefix"]))
            gateway = IPv4Address(row["gateway"])
        except (KeyError, TypeError, ValueError):
            continue
        net = interface.network
        if (any(net.subnet_of(private) for private in PRIVATE_RANGES)
                and gateway in net and gateway != interface.ip
                and interface.ip not in {net.network_address, net.broadcast_address}
                and gateway not in {net.network_address, net.broadcast_address}):
            candidates.add(interface)
    return next(iter(candidates)) if len(candidates) == 1 else None

def discover_lan():
    if sys.platform != "win32":
        return None
    power = Path(os.environ.get("SystemRoot", r"C:\Windows")) / "System32/WindowsPowerShell/v1.0/powershell.exe"
    try:
        result = subprocess.run([str(power), "-NoLogo", "-NoProfile", "-NonInteractive", "-Command", DISCOVERY],
                                capture_output=True, text=True, timeout=12,
                                creationflags=subprocess.CREATE_NO_WINDOW, check=True)
        return select_lan(json.loads(result.stdout))
    except (OSError, ValueError, UnicodeError, subprocess.SubprocessError):
        return None

def read_enabled(path):
    return read_setting("allow_lan", path=path, default=False) is True

@dataclass
class TrustedLAN:
    interface: IPv4Interface
    expires: float

class LocalNetwork:
    def __init__(self, port, *, path=SETTINGS_PATH, discovery=discover_lan, clock=None):
        self.port = port
        self.path = path
        self.discover = discovery
        self.clock = clock
        self.enabled = read_enabled(path)
        self.state = "checking" if self.enabled else "local"
        self.runner = None
        self.site = None
        self.target = None
        self.changed = asyncio.Event()
        self.version = 0

    def register(self, app):
        app[ACCESS] = self
        app.router.add_get(ROUTE, self.status, allow_head=False)
        app.router.add_post(ROUTE, self.update)

    def now(self):
        return self.clock() if self.clock else asyncio.get_running_loop().time()

    def accepts(self, host, local, peer):
        active = self.target
        return bool(self.enabled and active and self.now() < active.expires
                    and local == active.interface.ip and peer in active.interface.network
                    and host == f"{local}:{self.port}")

    async def close(self):
        self.target = None
        site, self.site = self.site, None
        if site:
            await site.stop()

    async def refresh(self):
        if not self.enabled:
            return
        version = self.version
        address = await asyncio.to_thread(self.discover)
        if version != self.version or not self.enabled:
            return
        if address is None or (self.target and self.target.interface != address):
            await self.close()
            if version != self.version or not self.enabled:
                return
        if address is None:
            self.state = "no-private-lan"
            return
        if not self.site and self.runner:
            site = web.TCPSite(self.runner, str(address.ip), self.port)
            try:
                await site.start()
            except OSError:
                self.state = "listen-failed"
                return
            if not self.enabled or version != self.version:
                await site.stop()
                return
            self.site = site
        if self.site:
            self.target = TrustedLAN(address, self.now()+26)
            self.state = "available"

    async def monitor(self):
        while True:
            self.changed.clear()
            if self.enabled:
                await self.refresh()
            try:
                await asyncio.wait_for(self.changed.wait(), 8)
            except TimeoutError:
                pass

    def reply(self, request, error=None, status=200):
        manage = can_manage(request, self.port)
        data = {"enabled": self.enabled, "can_manage": manage,
                "status": self.state if manage else "host-only",
                "url": f"http://{self.target.interface.ip}:{self.port}/"
                       if manage and self.target and self.now() < self.target.expires else None}
        if error:
            data["error"] = error
        return web.json_response(data, status=status, headers={"Cache-Control":"no-store"})

    async def status(self, request):
        return self.reply(request)

    async def update(self, request):
        if (not can_manage(request, self.port)
                or request.headers.getall("Origin", []) != [f"http://{request.host.lower()}"]
                or request.headers.get("Sec-Fetch-Site") not in {None, "same-origin"}):
            return self.reply(request, "Change network access on the Studio host.", 403)
        if (request.content_type != "application/json" or request.content_length is None
                or not 1 <= request.content_length <= 128):
            return self.reply(request, "Invalid network setting.", 400)
        try:
            data = json.loads(await request.read())
        except (ValueError, UnicodeError):
            return self.reply(request, "Invalid network setting.", 400)
        if not isinstance(data, dict) or set(data) != {"enabled"} or type(data["enabled"]) is not bool:
            return self.reply(request, "Invalid network setting.", 400)
        enabled = data["enabled"]
        try:
            write_setting("allow_lan", enabled, path=self.path)
        except (OSError, ValueError):
            return self.reply(request, "Could not save network access.", 500)
        if self.enabled != enabled:
            self.enabled = enabled
            self.version += 1
            self.state = "checking" if enabled else "local"
            self.changed.set()
            if not enabled:
                await self.close()
        return self.reply(request)

async def serve(app, network, *, control=None, begin_stop=None, listener=None, on_ready=None):
    runner = web.AppRunner(app, shutdown_timeout=1, access_log=None)
    await runner.setup()
    network.runner = runner
    try:
        site = (web.TCPSite(runner, "127.0.0.1", network.port) if listener is None
                else web.SockSite(runner, listener))
        await site.start()
        event("studio_local_listener_ready", port=network.port)
        if on_ready is not None:
            asyncio.get_running_loop().call_soon(on_ready)
        if control is None:
            await network.monitor()
        else:
            control.publish()
            monitor = asyncio.create_task(network.monitor())
            stop = asyncio.create_task(control.wait())
            try:
                done, _ = await asyncio.wait((monitor, stop), return_when=asyncio.FIRST_COMPLETED)
                for task in done:
                    task.result()
            finally:
                for task in (monitor, stop):
                    task.cancel()
                await asyncio.gather(monitor, stop, return_exceptions=True)
    finally:
        if begin_stop is not None:
            begin_stop()
        try:
            await runner.cleanup()
        finally:
            if control is not None:
                control.close()
