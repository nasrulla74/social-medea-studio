"""Offline checks for the deployment backup and subprocess wrapper."""

import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import install


class DeploymentTests(unittest.TestCase):
    def test_stream_binary_and_capture_text(self):
        with tempfile.TemporaryFile() as stream:
            install.command(
                sys.executable,
                "-c",
                "import sys; sys.stdout.buffer.write(bytes(range(256)))",
                stdout=stream,
            )
            stream.seek(0)
            result = install.command(
                sys.executable,
                "-c",
                "import sys; print(len(sys.stdin.buffer.read()))",
                stdin=stream,
                capture=True,
            )
            self.assertEqual(result, "256")

    def test_invalid_dump_is_never_published(self):
        with tempfile.TemporaryDirectory() as directory, patch.object(install, "HOME", Path(directory)):
            with (
                patch.object(
                    install,
                    "command",
                    side_effect=[None, subprocess.CalledProcessError(1, "pg_restore")],
                ),
                self.assertRaises(subprocess.CalledProcessError),
            ):
                install.backup_database("test-container", "test_db")
            self.assertEqual(list((Path(directory) / "backups").iterdir()), [])


if __name__ == "__main__":
    unittest.main()
