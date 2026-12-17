import argparse
import io
import json
import tempfile
import unittest
import uuid
from pathlib import Path
from unittest.mock import patch

import demo_pins


class DemoPinsTest(unittest.TestCase):
    @patch.object(demo_pins, "sql")
    def test_repeat_import_and_mime(self, sql):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "Кафе_О'Брайен.jpg"
            path.write_bytes(b"\x89PNG\r\n\x1a\nexample")
            args = argparse.Namespace(folder=path.parent, owner=uuid.uuid4(),
                                      lat=55, lon=83, dry_run=True)
            demo_pins.import_folder(args)
            sql.assert_not_called()
            args.dry_run = False
            demo_pins.import_folder(args)
            demo_pins.import_folder(args)
            self.assertEqual(sql.call_args_list[0], sql.call_args_list[1])
            statement = sql.call_args.args[0]
            self.assertIn("ON CONFLICT (id) DO NOTHING", statement)
            self.assertIn("data:image/png;base64,", statement)
            self.assertIn("Кафе О'Брайен".encode().hex(), statement)

    @patch.object(demo_pins, "urlopen")
    @patch.object(demo_pins, "sql")
    def test_bulk_upsert_and_failure(self, sql, urlopen):
        doc = {"pin_id": str(uuid.uuid4()), "name": "Озеро"}
        sql.return_value = json.dumps(doc)
        urlopen.return_value = io.BytesIO(b'{"errors":true,"items":[{"update":{"error":"failed"}}]}')
        with self.assertRaisesRegex(ValueError, "failed"):
            demo_pins.reindex(9200)
        request = urlopen.call_args.args[0]
        self.assertTrue(request.data.endswith(b"\n"))
        action, body = map(json.loads, request.data.splitlines())
        self.assertEqual(action, {"update": {"_id": doc["pin_id"]}})
        self.assertEqual(body, {"doc": doc, "doc_as_upsert": True})
        self.assertNotIn("image_url", sql.call_args.args[0])


if __name__ == "__main__":
    unittest.main()
