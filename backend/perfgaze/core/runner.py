"""Invoke the k6 binary as a subprocess and stream output."""

from __future__ import annotations

import shutil
import subprocess
from collections.abc import Iterator
from dataclasses import dataclass
from pathlib import Path

from rich.console import Console


class K6NotFoundError(RuntimeError):
    """Raised when the k6 binary cannot be located on PATH."""


@dataclass
class K6Result:
    """Outcome of a k6 invocation."""

    returncode: int
    ndjson_path: Path
    stdout: str
    stderr: str


def find_k6() -> str:
    """Locate the k6 binary or raise."""
    path = shutil.which("k6")
    if not path:
        raise K6NotFoundError(
            "k6 not found on PATH. Install it from https://k6.io/docs/get-started/installation/"
        )
    return path


def run_k6(
    script: Path,
    ndjson_out: Path,
    extra_args: list[str] | None = None,
    cwd: Path | None = None,
    console: Console | None = None,
    quiet: bool = False,
) -> K6Result:
    """Run k6 and stream stdout/stderr while emitting NDJSON to `ndjson_out`."""
    k6 = find_k6()
    ndjson_out.parent.mkdir(parents=True, exist_ok=True)

    cmd = [k6, "run", "--out", f"json={ndjson_out}", str(script)]
    if extra_args:
        cmd.extend(extra_args)

    console = console or Console()
    if not quiet:
        console.print(f"[dim]$ {' '.join(cmd)}[/dim]")

    proc = subprocess.Popen(  # noqa: S603 — user-supplied script is expected
        cmd,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        cwd=str(cwd) if cwd else None,
        text=True,
        encoding="utf-8",
        errors="replace",
        bufsize=1,
    )

    stdout_buf: list[str] = []
    stderr_buf: list[str] = []
    assert proc.stdout is not None
    assert proc.stderr is not None

    # Stream stdout live; collect stderr at end (k6 puts progress on stderr).
    for line in iter(proc.stdout.readline, ""):
        stdout_buf.append(line)
        if not quiet:
            console.print(line.rstrip(), highlight=False)
    proc.stdout.close()
    proc.wait()
    stderr_buf.append(proc.stderr.read())
    proc.stderr.close()

    return K6Result(
        returncode=proc.returncode,
        ndjson_path=ndjson_out,
        stdout="".join(stdout_buf),
        stderr="".join(stderr_buf),
    )


def iter_lines(path: Path) -> Iterator[str]:
    """Iterate raw lines from a (possibly gzipped) NDJSON file."""
    import gzip

    if path.suffix == ".gz":
        with gzip.open(path, "rt", encoding="utf-8") as f:
            yield from f
    else:
        with path.open("r", encoding="utf-8", buffering=1 << 20) as f:
            yield from f
