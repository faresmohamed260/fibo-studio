"""Side-effect-free preflight for Studio's guided Windows installer.

The caller supplies observed hardware and cryptographically verified local
inventory. This layer never probes a network, writes files or starts setup.
"""
from dataclasses import dataclass
from hashlib import sha256
import hmac
import json
import re
from urllib.parse import urlsplit


@dataclass(frozen=True)
class Artifact:
    id: str
    source: str
    bytes: int
    sha256: str
    installed_bytes: int
    scratch_bytes: int = 0
    activation_bytes: int = 0
    bundled: bool = False


@dataclass(frozen=True)
class Hardware:
    windows_build: int
    architecture: str
    gpu: str
    gpu_memory: int
    driver: str
    ram: int
    cuda_capability: tuple[int, int] | None = None
    installed_ram: int | None = None


@dataclass(frozen=True)
class Profile:
    # Defined by release qualification; not inferred from the host.
    windows_builds: frozenset[int]
    gpu_names: frozenset[str]
    gpu_memory: int
    drivers: frozenset[str]
    ram: int


@dataclass(frozen=True)
class CapabilityProfile:
    minimum_windows_build: int
    minimum_cuda_capability: tuple[int, int]
    minimum_nvidia_driver: str
    gpu_memory: int
    ram: int
    gpu_memory_advisory: bool = False
    ram_reserved_allowance: int = 0


def numeric_nvidia_driver(value):
    if not isinstance(value, str) or not re.fullmatch(r"[0-9]{1,5}\.[0-9]{1,5}", value):
        return None
    return tuple(map(int, value.split(".")))


def hardware_issues(hardware, profile):
    issues = []
    x64 = hardware.architecture.casefold() in ("x64", "amd64")
    if isinstance(profile, CapabilityProfile):
        windows_ok = hardware.windows_build >= profile.minimum_windows_build
        nvidia = hardware.gpu.casefold().startswith("nvidia ")
        gpu_ok = (nvidia and hardware.cuda_capability is not None
                  and hardware.cuda_capability >= profile.minimum_cuda_capability)
        installed = numeric_nvidia_driver(hardware.driver)
        required = numeric_nvidia_driver(profile.minimum_nvidia_driver)
        driver_ok = installed is not None and required is not None and installed >= required
        windows_help = f"Use Windows x64 build {profile.minimum_windows_build} or newer."
        major, minor = profile.minimum_cuda_capability
        gpu_help = f"Use an NVIDIA CUDA GPU with compute capability {major}.{minor} or newer."
        if not profile.gpu_memory_advisory:
            gpu_help += f" It requires at least {profile.gpu_memory // 1024**2:,} MiB of dedicated memory."
        driver_help = f"Install NVIDIA driver {profile.minimum_nvidia_driver} or newer, then retry."
    else:
        windows_ok = hardware.windows_build in profile.windows_builds
        gpu_ok = hardware.gpu.casefold() in {name.casefold() for name in profile.gpu_names}
        driver_ok = hardware.driver in profile.drivers
        windows_help = "Use a Windows x64 build qualified for this Studio release."
        gpu_help = "Use a qualified NVIDIA GPU with enough dedicated memory."
        driver_help = "Install a driver qualified for this release, then retry."
    if not x64 or not windows_ok:
        issues.append(("windows", windows_help))
    advisory = isinstance(profile, CapabilityProfile) and profile.gpu_memory_advisory
    if not gpu_ok or hardware.gpu_memory <= 0 or (not advisory and hardware.gpu_memory < profile.gpu_memory):
        issues.append(("gpu", gpu_help))
    if not driver_ok:
        issues.append(("gpu_driver", driver_help))
    allowance = profile.ram_reserved_allowance if isinstance(profile, CapabilityProfile) else 0
    known_nominal_short = (allowance > 0 and hardware.installed_ram is not None
                           and hardware.installed_ram < profile.ram)
    if hardware.ram <= 0 or hardware.ram < profile.ram - allowance or known_nominal_short:
        issues.append(("ram", "Use a machine that meets the release memory requirement."))
    return issues


@dataclass(frozen=True)
class Places:
    install_root: str
    staging_root: str
    install_volume: str
    staging_volume: str
    free_bytes: dict[str, int]


@dataclass(frozen=True)
class Plan:
    status: str
    download_bytes: int
    peak_bytes_by_volume: dict[str, int]
    pending: tuple[str, ...]
    approval_id: str | None
    issues: tuple[tuple[str, str], ...]
    approved_downloads: tuple[Artifact, ...] = ()
    warnings: tuple[str, ...] = ()


def _validate_artifacts(artifacts):
    if not artifacts:
        raise ValueError("The approved release manifest is empty.")
    seen = set()
    for item in artifacts:
        if not re.fullmatch(r"[a-z0-9][a-z0-9._-]{0,79}", item.id) or item.id in seen:
            raise ValueError("Invalid or duplicate artifact ID.")
        seen.add(item.id)
        if not re.fullmatch(r"[0-9a-f]{64}", item.sha256):
            raise ValueError(f"{item.id}: invalid SHA-256.")
        for quantity in (item.bytes, item.installed_bytes, item.scratch_bytes, item.activation_bytes):
            if type(quantity) is not int or quantity < 0:
                raise ValueError(f"{item.id}: invalid size.")
        if not item.bytes or not item.installed_bytes:
            raise ValueError(f"{item.id}: missing release size.")
        if type(item.bundled) is not bool:
            raise ValueError(f"{item.id}: invalid bundled source flag.")
        if item.bundled:
            if item.source != f"bundle:{item.id}":
                raise ValueError(f"{item.id}: invalid installer bundle source.")
            continue
        source = urlsplit(item.source)
        if (source.scheme != "https" or not source.hostname or
                source.username is not None or source.password is not None or source.fragment):
            raise ValueError(f"{item.id}: expected an approved HTTPS source without credentials.")


def make_plan(artifacts, hardware, profile, places, *, installed_verified=None,
              cache_verified=None, approved_id=None):
    """Plan using exact digest maps populated only by the verifier.

    Recompute with fresh disk/host observations after requesting approval.
    Any change to the pinned inputs, destination, verified inventory, or
    estimated space changes the approval ID. The transfer phase must use
    this same plan and never interpret an arbitrary nonempty token as consent.
    """
    artifacts = tuple(artifacts)
    _validate_artifacts(artifacts)
    if not all((places.install_root, places.staging_root,
                places.install_volume, places.staging_volume)):
        raise ValueError("Installer and staging paths and volumes must be resolved.")
    installed = installed_verified or {}
    cache = cache_verified or {}
    issues = hardware_issues(hardware, profile)
    warnings = ()
    if (isinstance(profile, CapabilityProfile) and profile.gpu_memory_advisory
            and 0 < hardware.gpu_memory < profile.gpu_memory):
        warnings = (f"Your GPU reports {hardware.gpu_memory // 1024**2:,} MiB of memory; "
                    f"{profile.gpu_memory // 1024**2:,} MiB is recommended, not required. "
                    "ComfyUI will manage GPU memory; editing may be slower or fail. "
                    "Setup must pass a real GPU edit before it reports success.",)
    if (isinstance(profile, CapabilityProfile) and profile.ram_reserved_allowance
            and profile.ram - profile.ram_reserved_allowance <= hardware.ram < profile.ram):
        nominal = "Firmware-reported installed RAM meets the requirement." if (
            hardware.installed_ram is not None and hardware.installed_ram >= profile.ram
        ) else "The installed RAM report is unavailable or below the nominal requirement."
        warnings += (f"Windows reports {hardware.ram // 1024**2:,} MiB of usable RAM after reserved memory. "
                     f"{nominal} Setup accepts the bounded reserve allowance only when the real checks pass.",)
    install = [a for a in artifacts if installed.get(a.id) != a.sha256]
    pending = [a for a in install if not a.bundled and cache.get(a.id) != a.sha256]
    download = sum(a.bytes for a in pending)
    peaks = {}
    def add_space(volume, byte_count):
        if byte_count:
            peaks[volume] = peaks.get(volume, 0) + byte_count
    add_space(places.install_volume, sum(a.installed_bytes for a in install) + sum(a.activation_bytes for a in artifacts))
    add_space(places.staging_volume, download + max((a.scratch_bytes for a in install), default=0))
    for volume, required in peaks.items():
        available = places.free_bytes.get(volume)
        if type(available) is not int or available < required:
            roles = []
            if volume == places.install_volume:
                roles.append("install")
            if volume == places.staging_volume:
                roles.append("temp")
            component = "install_drive" if "install" in roles else "temp_drive"
            issues.append((component, f"Free space on {volume} ({'/'.join(roles)}): needs {required} bytes."))
    if issues:
        return Plan("blocked", download, peaks, tuple(a.id for a in pending), None, tuple(issues), warnings=warnings)

    # This is a consent fingerprint, not a secret or a substitute for file verification.
    consent = {
        "version": 1, "install_root": places.install_root, "staging_root": places.staging_root,
        "install_volume": places.install_volume, "staging_volume": places.staging_volume,
        "peaks": peaks, "download": download, "warnings": warnings,
        "artifacts": [(a.id, a.source, a.bytes, a.sha256, a.installed_bytes, a.scratch_bytes, a.activation_bytes, a.bundled,
                       installed.get(a.id) == a.sha256, cache.get(a.id) == a.sha256)
                      for a in artifacts],
    }
    approval_id = sha256(json.dumps(consent, sort_keys=True, separators=(",", ":")).encode()).hexdigest()
    approved = (isinstance(approved_id, str) and bool(re.fullmatch(r"[a-f0-9]{64}", approved_id)) and
                hmac.compare_digest(approved_id, approval_id))
    status = "approved" if approved else "approval_required"
    return Plan(status, download, peaks, tuple(a.id for a in pending), approval_id, (), tuple(pending) if approved else (), warnings)
