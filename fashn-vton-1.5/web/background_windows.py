"""Keep the local GPU API available for the signed-in Windows user."""
import ctypes
import os
import socket
import subprocess
import sys
import time
from pathlib import Path

WEB_DIR = Path(__file__).resolve().parent


def main():
    # One supervisor per interactive session, including after repeated launches.
    kernel = ctypes.WinDLL("kernel32", use_last_error=True)
    kernel.CreateMutexW.restype = ctypes.c_void_p
    mutex = kernel.CreateMutexW(None, False, "Local\\OOTDStudioGpuSupervisor")
    if not mutex or ctypes.get_last_error() == 183:
        return
    log_dir = Path(os.environ["LOCALAPPDATA"]) / "OOTD"
    log_dir.mkdir(exist_ok=True)
    while True:
        with socket.socket() as probe:
            try:
                probe.bind(("127.0.0.1", 7860))
            except OSError:
                time.sleep(10)
                continue
        with (log_dir / "gpu-server.log").open("wb") as log:
            subprocess.run(
                [sys.executable, "-u", str(WEB_DIR / "server.py"), "7860"],
                cwd=WEB_DIR.parent, stdin=subprocess.DEVNULL,
                stdout=log, stderr=log, creationflags=subprocess.CREATE_NO_WINDOW,
            )
        time.sleep(5)


if __name__ == "__main__":
    main()
