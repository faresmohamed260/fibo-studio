"""Identify a setup-owned Windows loopback listener before using its API."""
import ctypes
from ctypes import wintypes
import socket
import sys


class _Row(ctypes.Structure):
    _fields_ = [(name, wintypes.DWORD) for name in
                ("state", "local_addr", "local_port", "remote_addr", "remote_port", "owner")]


def _listeners():
    if sys.platform != "win32":
        raise RuntimeError("Windows is required to verify the setup worker.")
    table = ctypes.WinDLL("iphlpapi", use_last_error=True).GetExtendedTcpTable
    table.argtypes = [wintypes.LPVOID, ctypes.POINTER(wintypes.DWORD), wintypes.BOOL,
                      wintypes.ULONG, ctypes.c_int, wintypes.ULONG]
    table.restype = wintypes.DWORD
    size = wintypes.DWORD()
    # AF_INET, TCP_TABLE_OWNER_PID_LISTENER. Windows may change the table
    # between the sizing call and the actual read, so tolerate brief churn.
    for _ in range(5):
        if size.value > 32 * 1024 * 1024:
            break
        data = ctypes.create_string_buffer(size.value) if size.value else None
        result = table(data, ctypes.byref(size), False, socket.AF_INET, 3, 0)
        if result == 122:  # ERROR_INSUFFICIENT_BUFFER
            continue
        if result != 0:
            raise ctypes.WinError(result)
        if data is None or size.value < 4:
            break
        count = wintypes.DWORD.from_buffer_copy(data).value
        width = ctypes.sizeof(_Row)
        if 4 + count * width > min(len(data), size.value):
            break
        return tuple(_Row.from_buffer_copy(data, 4 + index * width) for index in range(count))
    raise RuntimeError("Windows did not return a complete listener table.")


def owns_loopback_listener(port, pid):
    if type(port) is not int or not 0 < port <= 65535 or type(pid) is not int or pid <= 0:
        return False
    loopback = int.from_bytes(socket.inet_aton("127.0.0.1"), sys.byteorder)
    encoded_port = socket.htons(port)
    return any(row.owner == pid and row.local_addr == loopback and
               row.local_port & 0xffff == encoded_port for row in _listeners())
