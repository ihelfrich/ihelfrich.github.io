"""Match the public reproduction archive to the dashboard's released JSON."""

import hashlib
import json
from pathlib import Path
from zipfile import ZipFile


def check(data):
    manifest_bytes = (data / "reproduction.json").read_bytes()
    manifest = json.loads(manifest_bytes)
    root = manifest["root"] + "/"
    files = manifest["files"]
    with ZipFile(data / manifest["archive"]) as archive:
        entries = archive.namelist()
        intended = {root + filename for filename in (*files, "manifest.json")}
        if set(entries) != intended or len(entries) != len(intended):
            raise ValueError("The archive contains unexpected or duplicated files")
        if archive.read(root + "manifest.json") != manifest_bytes:
            raise ValueError("The public and archived manifests differ")
        for filename, expected in files.items():
            actual = hashlib.sha256(archive.read(root + filename)).hexdigest()
            if actual != expected:
                raise ValueError(f"The archived copy of {filename} differs from the manifest")
        for analysis in manifest["analyses"]:
            asset = analysis["published_asset"]
            if archive.read(root + analysis["expected"]) != (data / asset).read_bytes():
                raise ValueError(f"The reproduction package needs the current dashboard copy of {asset}")
    print(f"Verified archive contents and {len(manifest['analyses'])} published calculations.")


if __name__ == "__main__":
    check(Path(__file__).resolve().parents[1] / "public/data/cuba-evidence")
